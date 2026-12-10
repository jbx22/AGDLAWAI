import { NextRequest, NextResponse } from "next/server";
import { createAccount } from "@/lib/accounts";
import { validAccountEmail } from "@/lib/accountEmail";
import { validPassword } from "@/lib/accountPasswords";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const email = typeof body?.email === "string" ? body.email.toLowerCase().trim() : "";
    if (!validAccountEmail(email) || !validPassword(body?.password)) {
      return NextResponse.json({ detail: "Valid email and a 10–128 character password are required" }, { status: 400 });
    }
    const account = await createAccount({
      email, password: body.password,
      displayName: typeof body.name === "string" ? body.name.trim().slice(0, 150) || null : null,
      organisation: typeof body.organisation === "string" ? body.organisation.trim().slice(0, 150) || null : null,
    });
    return account ? NextResponse.json({ ok: true, userId: account.id }) :
      NextResponse.json({ detail: "Email already registered" }, { status: 409 });
  } catch {
    return NextResponse.json({ detail: "Account creation failed" }, { status: 500 });
  }
}
