import { NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/admin";
import { errorToResponse } from "@/lib/http-error";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { storageEnabled } from "@/lib/storage";

export async function GET() {
  try {
    await requireSuperAdmin();
    let database = false;
    try { await db.execute(sql`select 1`); database = true; } catch {}
    return NextResponse.json({ database, r2: storageEnabled, moyasar: Boolean(process.env.MOYASAR_SECRET_KEY), auth: Boolean(process.env.AUTH_SECRET) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    return errorToResponse(err) ?? NextResponse.json({ detail: "Configuration unavailable" }, { status: 503 });
  }
}
