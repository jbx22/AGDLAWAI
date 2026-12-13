import nodemailer from "nodemailer";
import { Resend } from "resend";

type Inquiry = { replyTo: string; subject: string; text: string };

function smtpConfigured() {
    return Boolean(process.env.AGD_SMTP_HOST && process.env.AGD_SMTP_USER && process.env.AGD_SMTP_PASSWORD);
}

export function verifiedExplorerEnabled() {
    return process.env.AGD_VERIFIED_TRIAL_ENABLED === "true" && Boolean(process.env.AUTH_SECRET) &&
        (smtpConfigured() || Boolean(process.env.RESEND_API_KEY && process.env.CONTACT_FROM_EMAIL));
}

export async function deliverEmail(to: string, message: { replyTo?: string; subject: string; text: string; html?: string }) {
    const from = process.env.CONTACT_FROM_EMAIL;
    if (smtpConfigured()) {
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

export function deliverInquiry(message: Inquiry, support = false) {
    const to = (support && process.env.SUPPORT_TO_EMAIL) || process.env.CONTACT_TO_EMAIL;
    return to ? deliverEmail(to, message) : Promise.resolve(false);
}
