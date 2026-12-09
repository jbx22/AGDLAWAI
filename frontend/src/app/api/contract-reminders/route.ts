import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { requireAuth } from "@/app/api/auth-helpers";
import { db } from "@/db";
import { contractReminders, users } from "@/db/schema";
import { errorToResponse } from "@/lib/http-error";

export async function GET() {
  try {
    const { userId } = await requireAuth();
    const [user] = await db.select({ verifiedAt: users.email_verified_at }).from(users).where(eq(users.id, userId));
    const reminders = await db.select({ id: contractReminders.id, deadline: contractReminders.deadline, notifyAt: contractReminders.notify_at })
      .from(contractReminders).where(and(eq(contractReminders.user_id, userId), isNull(contractReminders.sent_at)))
      .orderBy(asc(contractReminders.notify_at)).limit(100);
    return NextResponse.json({ verified: !!user?.verifiedAt, enabled: emailEnabled(), reminders });
  } catch (err) {
    return errorToResponse(err) ?? NextResponse.json({ detail: "Unable to load reminders" }, { status: 503 });
  }
}

function emailEnabled() {
  return process.env.AGD_EMAIL_REMINDERS_ENABLED === "true" &&
    Boolean(process.env.RESEND_API_KEY && process.env.CONTACT_FROM_EMAIL);
}

export async function POST(req: NextRequest) {
  try {
    const { userId } = await requireAuth();
    if (!emailEnabled()) return NextResponse.json({ detail: "Email reminders are unavailable" }, { status: 503 });

    const body = await req.json().catch(() => null);
    if (typeof body?.deadline !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.deadline) ||
        ![1, 3, 7, 14, 30].includes(body.leadDays)) {
      return NextResponse.json({ detail: "Enter a deadline and a valid reminder interval" }, { status: 400 });
    }
    // Saudi civil time is UTC+03:00. Use 09:00 on the selected reminder day.
    const deadline = new Date(`${body.deadline}T06:00:00Z`);
    if (Number.isNaN(deadline.getTime()) || deadline.toISOString().slice(0, 10) !== body.deadline) {
      return NextResponse.json({ detail: "Invalid deadline date" }, { status: 400 });
    }
    const notifyAt = new Date(deadline.getTime() - body.leadDays * 86400000);
    if (notifyAt.getTime() <= Date.now()) {
      return NextResponse.json({ detail: "Choose a reminder date in the future" }, { status: 400 });
    }

    const [user] = await db.select({ verifiedAt: users.email_verified_at }).from(users).where(eq(users.id, userId));
    if (!user?.verifiedAt) return NextResponse.json({ detail: "Verify your account email first" }, { status: 403 });

    await db.insert(contractReminders).values({ user_id: userId, deadline: body.deadline, notify_at: notifyAt })
      .onConflictDoNothing({ target: [contractReminders.user_id, contractReminders.deadline, contractReminders.notify_at] });
    return NextResponse.json({ ok: true, notifyAt });
  } catch (err) {
    return errorToResponse(err) ?? NextResponse.json({ detail: "Unable to create the reminder" }, { status: 503 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { userId } = await requireAuth();
    const id = req.nextUrl.searchParams.get("id");
    if (!id || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id)) {
      return NextResponse.json({ detail: "Invalid reminder" }, { status: 400 });
    }
    const [removed] = await db.delete(contractReminders).where(and(eq(contractReminders.id, id),
      eq(contractReminders.user_id, userId), isNull(contractReminders.claimed_until), isNull(contractReminders.sent_at)))
      .returning({ id: contractReminders.id });
    return removed ? NextResponse.json({ ok: true }) :
      NextResponse.json({ detail: "This reminder is no longer available for cancellation" }, { status: 409 });
  } catch (err) {
    return errorToResponse(err) ?? NextResponse.json({ detail: "Unable to cancel the reminder" }, { status: 503 });
  }
}
