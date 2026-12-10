import { NextResponse } from "next/server";
import { deliverInquiry } from "@/lib/contact-mail";
import { requireAuth } from "@/app/api/auth-helpers";
import { errorToResponse } from "@/lib/http-error";

type SupportPayload = {
  type?: string;
  subject?: string;
  message?: string;
  email?: string;
  link?: string;
};

export async function POST(request: Request) {
  const payload = (await request.json().catch(() => null)) as SupportPayload | null;

  if (!payload?.type || !payload?.subject || !payload?.message) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  try {
    const { userEmail } = await requireAuth();
    const sent = await deliverInquiry({
      subject: `AGD Support: ${payload.subject}`,
      replyTo: userEmail,
      text: [payload.type, userEmail, payload.link || "", "", payload.message].join("\n"),
    }, true);
    if (!sent) return NextResponse.json({ error: "Support delivery unavailable" }, { status: 503 });
  } catch (error) {
    return errorToResponse(error) ?? NextResponse.json({ error: "Support delivery failed" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
