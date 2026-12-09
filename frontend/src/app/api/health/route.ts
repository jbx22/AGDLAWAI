import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export async function GET() {
  const release = process.env.AGD_RELEASE_SHA;
  let latestMigration: string | null = null;
  let migrationCount: number | null = null;
  const privatePostgres = process.env.AGD_PRIVATE_POSTGRES === "true";
  if (privatePostgres) {
    try {
      const rows = await db.execute(sql`select count(*)::int as count, max(filename) as latest from agd_schema_migrations`);
      latestMigration = (rows as unknown as {latest:string|null}[])[0]?.latest ?? null;
      migrationCount = Number((rows as unknown as {count:number}[])[0]?.count ?? 0);
    } catch {
      return NextResponse.json({ ok: false, name: "AGD LAW AI", database: "unavailable" }, { status: 503 });
    }
  }
  return NextResponse.json({ ok: true, version: "1.3.0", revision: release && /^[a-f0-9]{40}$/i.test(release) ? release : null, latestMigration, migrations: migrationCount, name: "AGD LAW AI", database: privatePostgres ? "postgres" : "standalone" },
    { headers: { "Cache-Control": "no-store" } });
}
