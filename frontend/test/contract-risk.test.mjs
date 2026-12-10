import test from "node:test";
import assert from "node:assert/strict";
import { assessRisk } from "../src/lib/contractRisk.ts";
import { BILLING_PLANS, getTierPolicy, paidInvoiceTerms } from "../src/lib/billing/plans.ts";
test("all 25 matrix cells use the shared scoring and severity rule",()=>{for(let l=1;l<=5;l++)for(let i=1;i<=5;i++){const result=assessRisk(l,i);assert.equal(result.score,l*i*4);assert.ok(result.score>=result.level.min&&result.score<=result.level.max)}});
test("unknown or invalid inputs are never treated as low risk",()=>{for(const value of [null,0,6,1.5,NaN])assert.equal(assessRisk(value,3),null)});
test("severity boundaries",()=>{assert.equal(assessRisk(1,4).level.name,"low");assert.equal(assessRisk(1,5).level.name,"moderate");assert.equal(assessRisk(2,5).level.name,"high");assert.equal(assessRisk(4,4).level.name,"critical");assert.equal(assessRisk(5,5).score,100)});
test("published plan terms agree with the enforced allowances", () => {
    for (const [id, amount, limit] of [["explorer", 0, 2], ["business", 9900, 10], ["founder_pro", 49900, 110]]) {
        const plan = BILLING_PLANS[id];
        assert.equal(plan.amountHalalas, amount);
        assert.equal(plan.monthlyAiRequests, limit);
        assert.equal(getTierPolicy(plan.tier, id === "founder_pro" ? limit : null).monthlyAiRequests, limit);
    }
    assert.equal(getTierPolicy("Founder Pro", 500).monthlyAiRequests, 500);
    assert.equal(getTierPolicy("Founder Pro", null).monthlyAiRequests, 999999);
    assert.equal(getTierPolicy("Free").monthlyAiRequests, 0);
});

test("invoice settlement accepts the exact current and historical terms", () => {
    const { business, founder_pro, explorer } = BILLING_PLANS;
    assert.deepEqual(paidInvoiceTerms(business, 9900), { amount: 9900, limit: 10 });
    assert.deepEqual(paidInvoiceTerms(business, 11000), { amount: 11000, limit: 100 });
    assert.deepEqual(paidInvoiceTerms(founder_pro, 49900), { amount: 49900, limit: 110 });
    assert.deepEqual(paidInvoiceTerms(founder_pro, 37000, "500"), { amount: 37000, limit: 500 });
    assert.deepEqual(paidInvoiceTerms(founder_pro, 37000), { amount: 37000, limit: null });
    assert.equal(paidInvoiceTerms(founder_pro, 37000, "110"), null);
    assert.equal(paidInvoiceTerms(business, 9800), null);
    assert.equal(paidInvoiceTerms(explorer, 0), null);
});
