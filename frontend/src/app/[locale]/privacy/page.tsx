import { notFound } from "next/navigation";
import { PolicyPage } from "@/components/policy-page";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props) {
    return { title: ((await params).locale === "en" ? "Privacy Policy" : "سياسة الخصوصية") + " | AGD LAW AI" };
}

export default async function Page({ params }: Props) {
    const { locale } = await params;
    if (locale !== "ar" && locale !== "en") notFound();
    return <PolicyPage kind="privacy" locale={locale} />;
}
