import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export async function GET() {
  let migrationCount: number | null = null;
  const privatePostgres = process.env.AGD_PRIVATE_POSTGRES === "true";
  if (privatePostgres) {
    try {
      const rows = await db.execute(sql`select count(*)::int as count from agd_schema_migrations`);
      migrationCount = Number((rows as unknown as {count:number}[])[0]?.count ?? 0);
    } catch {
      return NextResponse.json({ ok: false, name: "AGD LAW AI", database: "unavailable" }, { status: 503 });
    }
  }
  return NextResponse.json({ ok: true, version: "1.2.0", migrations: migrationCount, name: "AGD LAW AI", database: privatePostgres ? "postgres" : "standalone" },
    { headers: { "Cache-Control": "no-store" } });
}
