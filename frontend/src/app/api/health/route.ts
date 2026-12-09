import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export async function GET() {
  const privatePostgres = process.env.AGD_PRIVATE_POSTGRES === "true";
  if (privatePostgres) {
    try {
      await db.execute(sql`select 1`);
    } catch {
      return NextResponse.json({ ok: false, name: "AGD LAW AI", database: "unavailable" }, { status: 503 });
    }
  }
  return NextResponse.json({ ok: true, version: "1.1.0", name: "AGD LAW AI", database: privatePostgres ? "postgres" : "standalone" },
    { headers: { "Cache-Control": "no-store" } });
}
