import { spawn } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import postgres from "postgres";

if (!process.env.AGD_DB_PASSWORD || !process.env.AUTH_SECRET || !process.env.DOWNLOAD_SIGNING_SECRET) {
  throw new Error("AGD production secrets are missing");
}
const url = new URL("postgresql://agd@database:5432/agd?sslmode=disable");
url.password = process.env.AGD_DB_PASSWORD;
process.env.DATABASE_URL = url.toString();

const sql = postgres(url.toString(), { max: 3, connect_timeout: 10, prepare: false });
await sql.begin(async tx => {
  await tx`select pg_advisory_xact_lock(hashtext('agd:database:migrations'))`;
  await tx`create table if not exists agd_schema_migrations (
    filename text primary key, applied_at timestamptz not null default now()
  )`;
  const current = new Set((await tx`select filename from agd_schema_migrations`).map(row => row.filename));
  const directory = new URL("../drizzle/", import.meta.url);
  const entries = (await readdir(directory)).filter(name => /^\d{4}_[a-z_]+\.sql$/.test(name)).sort();
  for (const file of entries) {
    if (current.has(file)) continue;
    const statements = (await readFile(new URL(file, directory), "utf8")).split("--> statement-breakpoint");
    for (const statement of statements) {
      if (statement.trim()) await tx.unsafe(statement);
    }
    await tx`insert into agd_schema_migrations (filename) values (${file})`;
  }
});

let expiring = false;
async function expireTerms() {
  if (expiring) return;
  expiring = true;
  try {
    const due = await sql`
      select t.user_id from agd_latest_terms t join user_profiles p on p.user_id = t.user_id
      where t.current_period_end <= now() and p.tier = t.tier
        and p.tier in ('Business', 'Founder Pro')
      order by t.current_period_end limit 500`;
    for (const { user_id } of due) await sql`select agd_expire_term(${user_id}::uuid)`;
  } catch {
    console.error("AGD subscription expiration failed");
  } finally {
    expiring = false;
  }
}
const expiryScheduler = setInterval(() => void expireTerms(), 60000).unref();
void expireTerms();

let sending = false;
async function deliverReminders() {
  if (sending || process.env.AGD_EMAIL_REMINDERS_ENABLED !== "true" ||
      !process.env.RESEND_API_KEY || !process.env.CONTACT_FROM_EMAIL) return;
  sending = true;
  try {
    const reminders = await sql.begin(tx => tx`
      with due as (
        select r.id, u.email
        from contract_reminders r
        join users u on u.id = r.user_id and u.email_verified_at is not null
        join user_profiles p on p.user_id = u.id and p.account_status = 'active'
        where not exists(select 1 from account_erasure_requests e where e.user_id=u.id and e.status<>'challenge' and e.reason is distinct from 'privileged_account') and r.notify_at <= now() and r.sent_at is null
          and (r.claimed_until is null or r.claimed_until < now())
        order by r.notify_at limit 20 for update of r skip locked
      )
      update contract_reminders r set claimed_until = now() + interval '15 minutes'
      from due where due.id = r.id returning r.id, r.deadline, due.email
    `);
    for (const reminder of reminders) {
      try {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            "Content-Type": "application/json",
            "Idempotency-Key": `agd-contract-reminder-${reminder.id}`,
          },
          body: JSON.stringify({
            from: process.env.CONTACT_FROM_EMAIL,
            to: [reminder.email],
            subject: "تذكير بموعد عقد من AGD LAW AI",
            text: `الموعد الذي حددته: ${reminder.deadline}\nYour contract deadline: ${reminder.deadline} (Riyadh time).`,
          }),
          signal: AbortSignal.timeout(10000),
        });
        if (response.ok) {
          await sql`update contract_reminders set sent_at = now() where id = ${reminder.id}`;
        } else {
          console.warn("AGD reminder provider returned", response.status);
        }
      } catch {
        console.warn("AGD reminder delivery failed");
      }
    }
  } catch {
    console.error("AGD reminder job failed");
  } finally {
    sending = false;
  }
}

let reminding = false;
async function remindSubscribers() {
  if (reminding) return;
  reminding = true;
  try {
    const response = await fetch("http://127.0.0.1:3000/api/internal/renewal-reminders", {
      method: "POST", headers: { Authorization: "Bearer " + process.env.AGD_REVIEW_WORKER_SECRET },
      signal: AbortSignal.timeout(280000),
    });
    if (!response.ok) console.warn("Subscription reminder worker unavailable", response.status);
  } catch { console.warn("Subscription reminder worker interrupted"); }
  finally { reminding = false; }
}
const renewalScheduler = setInterval(() => void remindSubscribers(), 60000).unref();

let processing = false;
async function processReviewJobs() {
  if(processing || process.env.AGD_BACKGROUND_REVIEW_ENABLED !== "true") return;
  processing = true;
  try {
    const response = await fetch("http://127.0.0.1:3000/api/internal/review-worker", {
      method:"POST",headers:{Authorization:"Bearer "+process.env.AGD_REVIEW_WORKER_SECRET},
      signal:AbortSignal.timeout(280000),
    });
    if(!response.ok) console.warn("Review worker unavailable",response.status);
  } catch { console.warn("Review worker invocation interrupted"); }
  finally { processing=false; }
}
const reviewScheduler=setInterval(()=>void processReviewJobs(),15000).unref();
let erasing = false;
async function eraseAccounts() {
  if (erasing) return;
  erasing = true;
  try {
    const response = await fetch("http://127.0.0.1:3000/api/internal/account-erasure", {
      method: "POST", headers: { Authorization: "Bearer " + process.env.AGD_REVIEW_WORKER_SECRET },
      signal: AbortSignal.timeout(280000),
    });
    if(!response.ok) console.warn("AGD account erasure worker unavailable",response.status);
  } catch { console.warn("AGD account erasure worker interrupted"); }
  finally { erasing=false; }
}
const erasureScheduler=setInterval(()=>void eraseAccounts(),60000).unref();
const scheduler = setInterval(() => void deliverReminders(), 60000).unref();
void deliverReminders();
const web = spawn(process.execPath, ["server.js"], { env: process.env, stdio: "inherit" });
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => web.kill(signal));
web.on("exit", async code => {
  clearInterval(erasureScheduler);
  clearInterval(renewalScheduler);
  clearInterval(expiryScheduler);
  clearInterval(scheduler);
  clearInterval(reviewScheduler);
  await sql.end({ timeout: 5 });
  process.exitCode = code ?? 0;
});
