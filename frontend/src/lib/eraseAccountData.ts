import { db } from "@/db";
import { sql } from "drizzle-orm";
import { eraseUserStorage } from "@/lib/storage";
import { envRoleForEmail } from "@/lib/admin";

export async function processAccountErasure() {
  const [candidate]=await db.execute<{user_id:string}>(sql`
    select user_id from account_erasure_requests where status='queued'
    and verified_at<now()-interval '30 minutes' order by verified_at limit 1`);
  if(!candidate) return "idle";
  const id=candidate.user_id;
  return db.transaction(async tx=>{
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"moyasar:"+id}))`);
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"chat-credit:"+id}))`);
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"agd-erasure:"+id}))`);
    const [r]=await tx.execute<{email:string;role:string;account_status:string;status:string}>(sql`
      select u.email,p.role,p.account_status,r.status from account_erasure_requests r
      join users u on u.id=r.user_id join user_profiles p on p.user_id=r.user_id where r.user_id=${id}::uuid for update of r,p,u`);
    if(!r||r.status!=="queued"||r.account_status!=="deletion_pending")return "idle";
    const hold=async(reason:string)=>{
      await tx.execute(sql`update account_erasure_requests set status='review',reason=${reason},review_at=now()+interval '7 days' where user_id=${id}::uuid`);
      return "review";
    };
    if(r.role!=="user"||envRoleForEmail(r.email)) return hold("privileged_account");
    const [blocked]=await tx.execute<{shared:boolean;billing:boolean}>(sql`
      select (
      exists(select 1 from workflows where user_id=${id} and is_system)
      or exists(select 1 from projects where user_id=${id} and shared_with <> '[]'::jsonb)
      or exists(select 1 from tabular_reviews where user_id=${id} and shared_with <> '[]'::jsonb)
      or exists(select 1 from workflow_shares s join workflows w on w.id=s.workflow_id where w.user_id=${id})
      or exists(select 1 from documents d join projects p on p.id=d.project_id where (p.user_id=${id})<>(d.user_id=${id}))
      or exists(select 1 from chats c join projects p on p.id=c.project_id where (p.user_id=${id})<>(c.user_id=${id}))
      or exists(select 1 from project_subfolders f join projects p on p.id=f.project_id where (p.user_id=${id})<>(f.user_id=${id}))
      or exists(select 1 from tabular_reviews t join projects p on p.id=t.project_id where (p.user_id=${id})<>(t.user_id=${id}))
      or exists(select 1 from tabular_review_chats c join tabular_reviews t on t.id=c.review_id where (t.user_id=${id})<>(c.user_id=${id}))
      or exists(select 1 from tabular_cells c join documents d on d.id=c.document_id join tabular_reviews t on t.id=c.review_id where d.user_id=${id} and t.user_id<>${id})
      or exists(select 1 from document_versions v join documents d on d.id=v.document_id
        where d.user_id=${id} and exists(select 1 from unnest(array[v.storage_path,v.pdf_storage_path]) k
        where k is not null and not(k like ${"documents/"+id+"/%"} or k like ${"generated/"+id+"/%"} or k like ${"converted-pdfs/"+id+"/%"})))
      or exists(select 1 from document_versions v join documents d on d.id=v.document_id
        where d.user_id<>${id} and exists(select 1 from unnest(array[v.storage_path,v.pdf_storage_path]) k
        where k like ${"documents/"+id+"/%"} or k like ${"generated/"+id+"/%"} or k like ${"converted-pdfs/"+id+"/%"}))
      ) as shared,
      (exists(select 1 from account_checkout_attempts where user_id=${id}::uuid and status='pending') or exists(select 1 from subscriptions where user_id=${id}::uuid and status not in ('paid','active','test_paid','canceled','cancelled','expired','failed','refunded'))) as billing`);
    if(blocked?.shared) return hold("shared_content");
    if(blocked?.billing) return hold("open_payment");
    // Frozen account storage has no new writes. Enumerating its exact prefixes also removes orphaned uploads.
    await eraseUserStorage(id);
    // Keep only detached transaction facts needed for financial reconciliation, never the account or its files.
    await tx.execute(sql`insert into erased_account_invoices(provider,invoice_id,amount_cents,currency,plan_id,paid_at,retention_review_at)
      select provider,provider_invoice_id,amount_cents,currency,plan_id,created_at,created_at+interval '6 years' from subscriptions
      where user_id=${id}::uuid and provider_invoice_id is not null and amount_cents>0 and provider='moyasar'
        and status in ('paid','active','refunded')
      on conflict(provider,invoice_id) do nothing`);
    // Remove private records and specific external sharing identifiers. Other owners' content remains.
    await tx.execute(sql`delete from workflow_shares where shared_by_user_id=${id} or lower(shared_with_email)=lower(${r.email})`);
    await tx.execute(sql`update projects set shared_with=(select coalesce(jsonb_agg(e),'[]'::jsonb) from jsonb_array_elements_text(shared_with) e where lower(e)<>lower(${r.email}))
      where user_id<>${id} and jsonb_typeof(shared_with)='array' and exists(select 1 from jsonb_array_elements_text(shared_with) e where lower(e)=lower(${r.email}))`);
    await tx.execute(sql`update tabular_reviews set shared_with=(select coalesce(jsonb_agg(e),'[]'::jsonb) from jsonb_array_elements_text(shared_with) e where lower(e)<>lower(${r.email}))
      where user_id<>${id} and jsonb_typeof(shared_with)='array' and exists(select 1 from jsonb_array_elements_text(shared_with) e where lower(e)=lower(${r.email}))`);
    await tx.execute(sql`delete from hidden_workflows where user_id=${id}`);
    await tx.execute(sql`delete from tabular_review_chats where user_id=${id}`);
    await tx.execute(sql`delete from tabular_reviews where user_id=${id}`);
    await tx.execute(sql`delete from chats where user_id=${id}`);
    await tx.execute(sql`delete from documents where user_id=${id}`);
    await tx.execute(sql`delete from projects where user_id=${id}`);
    await tx.execute(sql`delete from workflows where user_id=${id} and not is_system`);
    // Logs referencing this account can contain its email and IP; keep unrelated audit rows.
    await tx.execute(sql`delete from admin_audit_logs where actor_user_id=${id}::uuid or target_user_id=${id}::uuid or entity_id=${id} or lower(actor_email)=lower(${r.email})`);
    await tx.execute(sql`delete from users where id=${id}::uuid`);
    await tx.execute(sql`update account_erasure_requests set status='complete',completed_at=now(),reason=null,review_basis=null,review_at=now()+interval '90 days' where user_id=${id}::uuid`);
    return "complete";
  });
}
