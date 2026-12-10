import nodemailer from "nodemailer";
import { Resend } from "resend";

type Inquiry = { replyTo: string; subject: string; text: string };

export async function deliverInquiry(message: Inquiry, support = false) {
    const to = (support && process.env.SUPPORT_TO_EMAIL) || process.env.CONTACT_TO_EMAIL;
    const from = process.env.CONTACT_FROM_EMAIL;
    if (!to) return false;
    if (process.env.AGD_SMTP_HOST && process.env.AGD_SMTP_USER && process.env.AGD_SMTP_PASSWORD) {
        const mailer = nodemailer.createTransport({
            host: process.env.AGD_SMTP_HOST, port: 465, secure: true,
            auth: { user: process.env.AGD_SMTP_USER, pass: process.env.AGD_SMTP_PASSWORD },
            connectionTimeout: 8000, socketTimeout: 15000,
        });
        const result = await mailer.sendMail({ ...message, from: from || process.env.AGD_SMTP_USER, to });
        return result.accepted.length > 0;
    }
    if (!process.env.RESEND_API_KEY) return false;
    const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
        ...message, from: from || "AGD LAW AI <onboarding@resend.dev>", to,
    });
    return !error;
}
