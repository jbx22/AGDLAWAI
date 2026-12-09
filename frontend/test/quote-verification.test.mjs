import test from "node:test";
import assert from "node:assert/strict";
import {verifyDocumentQuote as verify} from "../src/lib/quoteVerification.ts";
const source="[Page 1]\nPayment is due within thirty days.\n\n[Page 2]\nيلتزم الطرف الأول بالسداد خلال ثلاثين يوماً.";
test("verifies exact page and Arabic text",()=>{assert.equal(verify(source,"Payment is due within thirty days.",1,true),"verified");assert.equal(verify(source,"يلتزم الطرف الأول بالسداد",2,true),"verified");});
test("rejects wrong page and fabricated words",()=>{assert.equal(verify(source,"Payment is due within thirty days.",2,true),"unverified");assert.equal(verify(source,"Payment is due within sixty days.",1,true),"unverified");});
test("unpaginated text does not establish a page",()=>assert.equal(verify("Payment is due within thirty days.","Payment is due within thirty days.",5,false),"quote_only"));
test("requires actual consecutive page boundaries",()=>{assert.equal(verify(source,"within thirty days.[[PAGE_BREAK]]يلتزم الطرف الأول","1-2",true),"verified");assert.equal(verify(source,"Payment is due[[PAGE_BREAK]]يلتزم الطرف الأول","1-2",true),"unverified")});
