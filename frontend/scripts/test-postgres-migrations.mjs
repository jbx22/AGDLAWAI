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
    for(const file of files){for(const stmt of (await readFile(new URL(file,dir),"utf8")).split("--> statement-breakpoint"))if(stmt.trim())await tx.unsafe(stmt);}
  });
  const tables=await sql`select table_name from information_schema.tables where table_schema='public'`;
  for(const name of ["users","user_profiles","document_versions","contract_playbooks","contract_reminders","project_integrity_exports","contract_review_jobs"])assert.ok(tables.some(t=>t.table_name===name),name);
  const cols=await sql`select column_name from information_schema.columns where table_name='user_profiles'`;
  assert.ok(cols.some(c=>c.column_name==="monthly_ai_limit"));
  const [constraint]=await sql`select count(*)::int as count from pg_constraint where conrelid='project_integrity_exports'::regclass and contype='f'`;
  assert.equal(constraint.count,2);
  console.log("Applied",files.length,"tracked SQL migrations; schema and foreign keys verified.");
}finally{await sql.end();}
