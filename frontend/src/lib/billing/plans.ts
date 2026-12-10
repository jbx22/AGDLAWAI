export type BillingPlanId = "explorer" | "business" | "founder_pro" | "enterprise";

export type BillingPlan = {
    id: BillingPlanId;
    tier: string;
    amountHalalas: number;
    descriptionAr: string;
    descriptionEn: string;
    monthlyAiRequests: number;
    allowedModels: string[];
};

export const BILLING_PLANS: Record<BillingPlanId, BillingPlan> = {
    explorer: {
        id: "explorer",
        tier: "Explorer",
        amountHalalas: 0,
        descriptionAr: "AGD LAW AI المستكشف - مجاني",
        descriptionEn: "AGD LAW AI Explorer - Free",
        monthlyAiRequests: 2,
        allowedModels: ["DeepSeek V4 Flash"],
    },
    business: {
        id: "business",
        tier: "Business",
        amountHalalas: 9900,
        descriptionAr: "AGD LAW AI باقة الأعمال - شهري",
        descriptionEn: "AGD LAW AI Business subscription - monthly",
        monthlyAiRequests: 10,
        allowedModels: ["DeepSeek V4 Flash"],
    },
    founder_pro: {
        id: "founder_pro",
        tier: "Founder Pro",
        amountHalalas: 49900,
        descriptionAr: "AGD LAW AI باقة المؤسس الاحترافية - شهري",
        descriptionEn: "AGD LAW AI Founder Pro - monthly",
        monthlyAiRequests: 110,
        allowedModels: ["DeepSeek V4 Flash"],
    },
    enterprise: {
        id: "enterprise",
        tier: "Enterprise",
        amountHalalas: 0,
        descriptionAr: "AGD LAW AI المؤسسات - تسعير مخصص",
        descriptionEn: "AGD LAW AI Enterprise - Custom pricing",
        monthlyAiRequests: 999999,
        allowedModels: ["DeepSeek V4 Flash"],
    },
};

export function monthlyPrice(planId: "business" | "founder_pro", locale: "ar" | "en") {
    const price = BILLING_PLANS[planId].amountHalalas / 100;
    return locale === "ar" ? `${price} ر.س` : `SAR ${price}`;
}

export function monthlyRequests(planId: "explorer" | "business" | "founder_pro", locale: "ar" | "en") {
    const limit = BILLING_PLANS[planId].monthlyAiRequests;
    if (locale === "ar") {
        const label = `طلبات الذكاء الاصطناعي الشهرية (${limit})`;
        return planId === "founder_pro" ? label + " للاشتراكات الجديدة" : label;
    }
    const label = `${limit} AI requests/month`;
    return planId === "founder_pro" ? label + " for new subscriptions" : label;
}

// The provider may return a paid invoice issued before the price change.
export function paidInvoiceTerms(plan: BillingPlan, amount?: number, founderLimit?: string) {
    if (plan.id !== "business" && plan.id !== "founder_pro") return null;
    if (amount === plan.amountHalalas) return { amount, limit: plan.monthlyAiRequests };
    if (plan.id === "business" && amount === 11000) return { amount, limit: 100 };
    if (plan.id === "founder_pro" && amount === 37000) {
        if (founderLimit == null) return { amount, limit: null };
        if (String(founderLimit) === "500") return { amount, limit: 500 };
    }
    return null;
}

export type TierPolicy = {
    tier: string;
    monthlyAiRequests: number;
    deepseek: boolean;
    openai: boolean;
};

export const TIER_POLICIES: Record<string, TierPolicy> = {
    Free: {
        tier: "Free",
        monthlyAiRequests: 0,
        deepseek: false,
        openai: false,
    },
    Explorer: {
        tier: "Explorer",
        monthlyAiRequests: BILLING_PLANS.explorer.monthlyAiRequests,
        deepseek: true,
        openai: false,
    },
    Business: {
        tier: "Business",
        monthlyAiRequests: BILLING_PLANS.business.monthlyAiRequests,
        deepseek: true,
        openai: false,
    },
    "Founder Pro": {
        tier: "Founder Pro",
        monthlyAiRequests: 999999,
        deepseek: true,
        openai: false,
    },
    Enterprise: {
        tier: "Enterprise",
        monthlyAiRequests: 999999,
        deepseek: true,
        openai: false,
    },
};

export function normalizeTier(tier: string | null | undefined): keyof typeof TIER_POLICIES {
    if (tier && tier in TIER_POLICIES) return tier as keyof typeof TIER_POLICIES;
    return "Free";
}

export function normalizePlanId(planId: string | null | undefined): BillingPlanId {
    if (planId === "professional") return "business";
    if (planId && planId in BILLING_PLANS) return planId as BillingPlanId;
    return "explorer";
}

export function getTierPolicy(tier: string | null | undefined, monthlyLimit?: number | null): TierPolicy {
    const policy = TIER_POLICIES[normalizeTier(tier)];
    if ((policy.tier === "Founder Pro" || policy.tier === "Business") &&
        typeof monthlyLimit === "number" && Number.isSafeInteger(monthlyLimit) && monthlyLimit >= 0) {
        return { ...policy, monthlyAiRequests: monthlyLimit };
    }
    return policy;
}

export function getBillingPlan(id: string | null | undefined): BillingPlan | null {
    if (!id) return null;
    return BILLING_PLANS[id as BillingPlanId] ?? BILLING_PLANS[normalizePlanId(id)] ?? null;
}

