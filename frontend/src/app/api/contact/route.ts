import { NextResponse } from "next/server";
import { deliverInquiry } from "@/lib/contact-mail";

type ContactPayload = {
    name?: string;
    email?: string;
    phone?: string;
    country?: string;
    topic?: string;
    message?: string;
    locale?: string;
};

export async function POST(request: Request) {
    const payload = (await request.json().catch(() => null)) as ContactPayload | null;

    if (!payload?.name || !payload?.email || !payload?.topic || !payload?.message) {
        return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(payload.email) || payload.message.length > 12000) {
        return NextResponse.json({ error: "Invalid inquiry" }, { status: 400 });
    }
    try {
        const sent = await deliverInquiry({
            subject: `AGD contact request: ${payload.topic}`,
            replyTo: payload.email,
            text: [
                `Name: ${payload.name}`,
                `Email: ${payload.email}`,
                `Phone: ${payload.phone ?? ""}`,
                `Country: ${payload.country ?? ""}`,
                `Topic: ${payload.topic}`,
                `Locale: ${payload.locale ?? ""}`,
                "",
                payload.message,
            ].join("\n"),
        });
        if (!sent) return NextResponse.json({ error: "Contact delivery failed" }, { status: 502 });
    } catch {
        return NextResponse.json({ error: "Contact delivery failed" }, { status: 502 });
    }

    return NextResponse.json({ ok: true });
}

