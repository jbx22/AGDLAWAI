import { verifiedExplorerEnabled } from "@/lib/contact-mail";
import { SubscriptionPage } from "@/components/subscription-page";

export const dynamic = "force-dynamic";

type Props = {
    params: Promise<{ locale?: string }>;
    searchParams: Promise<{ lang?: string; payment?: string; plan?: string }>;
};

export default async function Page({ params, searchParams }: Props) {
    const [route, query] = await Promise.all([params, searchParams]);
    return <SubscriptionPage locale={route.locale === "en" || query.lang === "en" ? "en" : "ar"}
        checkoutEnabled={Boolean(process.env.MOYASAR_SECRET_KEY?.trim())}
        testMode={process.env.MOYASAR_SECRET_KEY?.trim().startsWith("sk_test_") ?? false}
        trialEnabled={verifiedExplorerEnabled()}
        selectedPlan={query.plan} payment={query.payment} />;
}
