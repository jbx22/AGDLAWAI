import test from "node:test";
import assert from "node:assert/strict";
import { assessRisk } from "../src/lib/contractRisk.ts";
import { BILLING_PLANS, getTierPolicy } from "../src/lib/billing/plans.ts";
test("all 25 matrix cells use the shared scoring and severity rule",()=>{for(let l=1;l<=5;l++)for(let i=1;i<=5;i++){const result=assessRisk(l,i);assert.equal(result.score,l*i*4);assert.ok(result.score>=result.level.min&&result.score<=result.level.max)}});
test("unknown or invalid inputs are never treated as low risk",()=>{for(const value of [null,0,6,1.5,NaN])assert.equal(assessRisk(value,3),null)});
test("severity boundaries",()=>{assert.equal(assessRisk(1,4).level.name,"low");assert.equal(assessRisk(1,5).level.name,"moderate");assert.equal(assessRisk(2,5).level.name,"high");assert.equal(assessRisk(4,4).level.name,"critical");assert.equal(assessRisk(5,5).score,100)});
test("new plan terms and existing entitlements",()=>{assert.equal(BILLING_PLANS.explorer.monthlyAiRequests,5);assert.equal(BILLING_PLANS.business.amountHalalas,11000);assert.equal(BILLING_PLANS.business.monthlyAiRequests,100);assert.equal(BILLING_PLANS.founder_pro.amountHalalas,37000);assert.equal(BILLING_PLANS.founder_pro.monthlyAiRequests,500);assert.equal(getTierPolicy("Founder Pro",500).monthlyAiRequests,500);assert.equal(getTierPolicy("Founder Pro",null).monthlyAiRequests,999999)});
