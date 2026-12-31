import { sql } from "drizzle-orm";
import { db } from "@/db";
import { authorizedWorker } from "@/lib/workerAuth";
import { sandboxAccount } from "@/lib/billing/sandbox";
import { renewalMessage } from "@/lib/billing/renewal";
import { deliverEmail } from "@/lib/contact-mail";

export async function POST(req: Request) {
    if (!authorizedWorker(req)) return new Response(null, { status: 404 });
    const jobs = await db.execute<{ subscription_id: string; days_before: number }>(sql`
        insert into subscription_reminders (subscription_id, days_before, retry_at)
        select d.id, d.days_before, now() + interval '10 minutes'
        from agd_subscription_notices d left join subscription_reminders r
          on r.subscription_id = d.id and r.days_before = d.days_before
        where r.sent_at is null and (r.retry_at is null or r.retry_at <= now())
        order by d.current_period_end, d.id limit 10
        on conflict (subscription_id, days_before) do update set retry_at = excluded.retry_at
        where subscription_reminders.sent_at is null and subscription_reminders.retry_at <= now()
        returning subscription_id, days_before`);
    let sent = 0;
    for (const job of jobs) {
        try {
            // Recheck after claiming so a newer payment supersedes queued work.
            const [term] = await db.execute<{ user_id: string; provider: string; email: string; tier: string; current_period_end: string }>(sql`
                select * from agd_subscription_notices d where id = ${job.subscription_id} and days_before = ${job.days_before}
                and not exists(select 1 from account_erasure_requests e where e.user_id=d.user_id and e.status<>'challenge' and e.reason is distinct from 'privileged_account')`);
            if (!term || (term.provider === "moyasar_test" && !sandboxAccount(term.user_id))) continue;
            const message = renewalMessage(term.tier, new Date(term.current_period_end), job.days_before);
            if (!await deliverEmail(term.email, message)) throw new Error("Delivery rejected");
            await db.execute(sql`update subscription_reminders set sent_at = now()
                where subscription_id = ${job.subscription_id} and days_before = ${job.days_before}`);
            sent++;
        } catch {
            console.warn("Subscription reminder delivery failed");
        }
    }
    return Response.json({ sent });
}
