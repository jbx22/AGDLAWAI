import assert from "node:assert/strict";
import {readdir,readFile} from "node:fs/promises";
import postgres from "postgres";
const url=process.env.AGD_TEST_DATABASE_URL;
if(!url || new URL(url).pathname!=="/agd_test" || new URL(url).hostname!=="127.0.0.1") throw Error("Disposable local test database required");
const sql=postgres(url,{max:1,prepare:false});
try {
  const dir=new URL("../drizzle/",import.meta.url);
  const files=(await readdir(dir)).filter(name=>/^\d{4}_[a-z_]+\.sql$/.test(name)).sort();
  await sql.begin(async tx=>{
    for(const file of files){
      if(file==="0006_chat_generation_checkpoints.sql"){
        const [legacy]=await tx`insert into chats(user_id,title) values('legacy-fixture','before checkpoints') returning id`;
        await tx`insert into chat_messages(chat_id,role,content) values(${legacy.id},'assistant','[{"type":"content","text":"نص تجريبي قديم"}]'::jsonb)`;
      }
      for(const stmt of (await readFile(new URL(file,dir),"utf8")).split("--> statement-breakpoint"))if(stmt.trim())await tx.unsafe(stmt);}
  });
  const [legacy]=await sql`select m.content,m.generation_state from chat_messages m join chats c on c.id=m.chat_id where c.user_id='legacy-fixture'`;
  assert.equal(legacy.content[0].text,"نص تجريبي قديم"); assert.equal(legacy.generation_state,null);
  const tables=await sql`select table_name from information_schema.tables where table_schema='public'`;
  for(const name of ["users","user_profiles","document_versions","contract_playbooks","contract_reminders","project_integrity_exports","contract_review_jobs"])assert.ok(tables.some(t=>t.table_name===name),name);
  const cols=await sql`select column_name from information_schema.columns where table_name='user_profiles'`;
  assert.ok(cols.some(c=>c.column_name==="monthly_ai_limit"));
  const [constraint]=await sql`select count(*)::int as count from pg_constraint where conrelid='project_integrity_exports'::regclass and contype='f'`;
  assert.equal(constraint.count,2);

  // Exercise the persisted queue constraints and owner/lease predicates with synthetic rows.
  const [owner]=await sql`insert into users(email,password_hash,password_salt) values('queue-owner@example.invalid','test','test') returning id`;
  const [other]=await sql`insert into users(email,password_hash,password_salt) values('queue-other@example.invalid','test','test') returning id`;
  const [job]=await sql`insert into contract_review_jobs(user_id,request_id,title,excerpt,party,jurisdiction)
    values(${owner.id},'00000000-0000-4000-8000-000000000001','Synthetic','Synthetic excerpt','buyer','KSA') returning id`;
  assert.equal((await sql`select id from contract_review_jobs where id=${job.id} and user_id=${other.id}`).length,0);
  await assert.rejects(()=>sql`insert into contract_review_jobs(user_id,request_id,title,excerpt,party,jurisdiction)
    values(${owner.id},'00000000-0000-4000-8000-000000000001','Duplicate','Synthetic','buyer','KSA')`,e=>e.code==="23505");
  await sql`update contract_review_jobs set status='running',lease_token='00000000-0000-4000-8000-000000000002',lease_until=now()+interval '5 minutes' where id=${job.id}`;
  await sql`update contract_review_jobs set stage=1,results='[{"stage":"terms","text":"Synthetic"}]'::jsonb,status='queued',lease_token=null,lease_until=null where id=${job.id} and lease_token='00000000-0000-4000-8000-000000000002' and status='running'`;
  const [progress]=await sql`select stage,results,status from contract_review_jobs where id=${job.id}`;
  assert.equal(progress.stage,1);assert.equal(progress.results.length,1);assert.equal(progress.status,"queued");
  await sql`update contract_review_jobs set status='running',lease_token='00000000-0000-4000-8000-000000000003',lease_until=now()+interval '5 minutes' where id=${job.id}`;
  await sql`update contract_review_jobs set status='cancelled',lease_token=null,lease_until=null where id=${job.id} and user_id=${owner.id}`;
  assert.equal((await sql`update contract_review_jobs set stage=2 where id=${job.id} and lease_token='00000000-0000-4000-8000-000000000003' and status='running' returning id`).length,0);
  await assert.rejects(()=>sql`update contract_review_jobs set stage=4 where id=${job.id}`,e=>e.code==="23514");
  console.log("Queue persistence, unique requests, owner predicates and cancelled lease fencing verified.");
  const [chat] = await sql`insert into chats(user_id,title) values(${owner.id},'synthetic') returning id`;
  const [turn] = await sql`insert into chat_messages(chat_id,role,generation_state,request_id)
    values(${chat.id},'assistant','running',gen_random_uuid()) returning id,request_id`;
  await assert.rejects(()=>sql`insert into chat_messages(chat_id,role,generation_state) values(${chat.id},'assistant','running')`,e=>e.code==="23505");
  assert.equal((await sql`delete from chats where id=${chat.id} and user_id=${other.id} returning id`).length,0);
  assert.equal((await sql`select id from chat_messages where id=${turn.id}`).length,1);
  await sql`update chat_messages set generation_state='interrupted' where id=${turn.id}`;
  assert.equal((await sql`update chat_messages set generation_state='completed' where id=${turn.id} and generation_state='running' returning id`).length,0);
  await assert.rejects(()=>sql`insert into chat_messages(chat_id,role,request_id) values(${chat.id},'assistant',${turn.request_id})`,e=>e.code==="23505");
  await sql`delete from chats where id=${chat.id} and user_id=${owner.id}`;
  assert.equal((await sql`select id from chat_messages where id=${turn.id}`).length,0);
  console.log("Chat isolation, checkpoint fencing and cascading deletion verified.");
  console.log("Applied",files.length,"tracked SQL migrations; schema and foreign keys verified.");
}finally{await sql.end();}
