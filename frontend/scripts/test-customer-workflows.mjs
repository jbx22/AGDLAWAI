import assert from "node:assert/strict";
import {createServer} from "node:http";
import {spawn} from "node:child_process";
import {createHash,randomBytes,randomUUID,scryptSync} from "node:crypto";
import {setTimeout as delay} from "node:timers/promises";
import postgres from "postgres";
import {BUILT_IN_WORKFLOWS} from "../src/lib/builtinWorkflows.ts";
import {startGoogleFixture} from "./fixtures/google-oidc.mjs";

const dsn = new URL(process.env.DATABASE_URL);
if (dsn.hostname !== "127.0.0.1" || dsn.pathname !== "/agd_test") throw Error("Disposable CI database required");
const sql = postgres(dsn.toString(),{max:2,prepare:false});
const origin = "http://localhost:3411";
const password = randomBytes(18).toString("hex");
let providerCalls = 0, reviewerRead = false, parentReceivedBrief = false;
let priorToolActivity = false;
const receivedWorkflowPrompts = new Set();
const deliveredCodes = new Map();
const reminderEmails = [];
const workerSecret = randomBytes(32).toString("hex");
const remind = async () => {
    const result = await fetch(origin + "/api/internal/renewal-reminders", {
        method: "POST", headers: { Authorization: "Bearer " + workerSecret },
    });
    assert.equal(result.status, 200);
    return (await result.json()).sent;
};
const localModel = createServer(async(req,res) => {
    const chunks = [];
    for await(const chunk of req) chunks.push(chunk);
    const data = JSON.parse(Buffer.concat(chunks).toString());
    if (req.url === "/emails") {
        assert.equal(req.headers.authorization, "Bearer fixture-mail");
        const email = Array.isArray(data.to) ? data.to[0] : data.to;
        assert.ok(email.endsWith("@example.invalid"));
        if (data.html?.includes("تجديد الاشتراك")) {
            reminderEmails.push({ email, ...data });
            res.writeHead(200, { "content-type": "application/json" });
            return res.end(JSON.stringify({ id: randomUUID() }));
        }
        const code = /Your verification code is (\d{6})/.exec(data.text)?.[1];
        assert.ok(code);
        deliveredCodes.set(email, code);
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify({ id: randomUUID() }));
    }
    assert.equal(req.url,"/v1/chat/completions");
    assert.equal(data.model,"ci-model");
    providerCalls++;
    if (data.stream) {
        res.writeHead(200,{"content-type":"text/event-stream"});
        const names = data.tools?.map(tool=>tool.function.name) ?? [];
        let delta = {content:"Synthetic streaming answer."};
        const call=(name,input)=>({tool_calls:[{index:0,id:randomUUID(),type:"function",function:{name,arguments:JSON.stringify(input)}}]});
        const last=data.messages.at(-1);
        for (const template of BUILT_IN_WORKFLOWS.filter(w => w.type === "assistant")) {
            if (last.content?.includes(template.prompt_md)) receivedWorkflowPrompts.add(template.id);
        }
        if (last.content?.includes("Summarize the synthetic clause.")) {
            priorToolActivity = data.messages.some(message => message.role === "assistant" &&
                message.content?.includes('read_document → "Prior fixture.docx"'));
        }
        if (last.content?.includes("interrupt-stream-fixture")) {
            res.end("data: "+JSON.stringify({choices:[{delta:{content:"Partial synthetic answer."}}]})+"\r\n\r\n");
            return;
        }
        if(names.includes("delegate_document_review")) {
            if(last.role !== "tool") delta=call("delegate_document_review",{task:"Check the synthetic text",documents:["doc-0"]});
            else parentReceivedBrief=last.content.includes("Verified fixture brief");
        } else if(names.length===1 && names[0]==="read_document") {
            if(last.role !== "tool") delta=call("read_document",{doc_id:"doc-0"});
            else {
                reviewerRead=last.content.includes("Synthetic contract fixture");
                delta={content:"Verified fixture brief"};
            }
        }
        res.end('data: '+JSON.stringify({choices:[{delta}]})+'\n\ndata: [DONE]\n\n');
        return;
    }
    res.writeHead(200,{"content-type":"application/json"});
    res.end(JSON.stringify({choices:[{finish_reason:data.messages.at(-1)?.content.includes("truncate-fixture") ? "length" : "stop",message:{content:"Synthetic proposed clause."}}]}));
});
await new Promise(resolve=>localModel.listen(0,"127.0.0.1",resolve));
const google = await startGoogleFixture(origin);
const server = spawn(process.execPath,["--import","./scripts/fixtures/google-discovery.mjs","--import","./scripts/fixtures/moyasar.mjs",".next/standalone/server.js"],{stdio:"inherit",env:{
    ...process.env,MOYASAR_SECRET_KEY:"fixture-only",NEXT_PUBLIC_APP_URL:origin,PORT:"3411",HOSTNAME:"127.0.0.1",AUTH_URL:origin,AUTH_SECRET:randomBytes(32).toString("hex"),
    AGD_VERIFIED_TRIAL_ENABLED:"true", AGD_SMTP_HOST:"", CONTACT_FROM_EMAIL:"verify@example.invalid",
    RESEND_API_KEY:"fixture-mail", RESEND_BASE_URL:"http://127.0.0.1:"+localModel.address().port,
    AGD_DOCUMENT_STORAGE:"local",
    AGD_BACKGROUND_REVIEW_ENABLED:"true",AGD_REVIEW_WORKER_SECRET:workerSecret,
    AUTH_GOOGLE_ID:google.clientId,AUTH_GOOGLE_SECRET:google.clientSecret,AGD_TEST_GOOGLE_ORIGIN:google.origin,
    AGD_DRIVE_CLIENT_ID:"ci-public-client",AGD_DRIVE_PROJECT_NUMBER:"123",AGD_DRIVE_BROWSER_KEY:"ci-browser-key",
    AGD_OLLAMA_URL:"http://127.0.0.1:"+localModel.address().port,AGD_OLLAMA_MODEL:"ci-model"
}});
async function signIn(tier = "Explorer") {
    const email = randomUUID()+"@example.invalid", salt = randomBytes(16).toString("hex");
    const hash = "scrypt:"+scryptSync(password,salt,64).toString("hex");
    const [user] = await sql`insert into users(email,password_hash,password_salt) values(${email},${hash},${salt}) returning id`;
    await sql`insert into user_profiles(user_id,tier) values(${user.id},${tier})`;
    const cookies = new Map();
    const request = async(path,options={}) => {
        const res = await fetch(origin+path,{...options,redirect:"manual",headers:{
            cookie:[...cookies.values()].join("; "),origin,...options.headers
        }});
        for (const raw of res.headers.getSetCookie()) {
            const pair=raw.split(";")[0]; cookies.set(pair.slice(0,pair.indexOf("=")),pair);
        }
        return res;
    };
    const {csrfToken}=await (await request("/api/auth/csrf")).json();
    const logged=await request("/api/auth/callback/credentials",{method:"POST",body:new URLSearchParams({email,password,csrfToken,callbackUrl:origin})});
    assert.ok([200,302,303].includes(logged.status));
    assert.equal((await (await request("/api/auth/session")).json()).user?.email,email);
    return {user,request,cookies,email};
}
function json(method,data) { return {method,headers:{"content-type":"application/json"},body:JSON.stringify(data)}; }
try {
    let ready=false;
    for(let i=0;i<240;i++) {
        assert.equal(server.exitCode, null, "Next.js exited during startup");
        try { if ((await fetch(origin+"/api/auth/csrf")).ok) { ready=true;break; } } catch {}
        await delay(250);
    }
    assert.ok(ready,"Next.js startup");
    for(const path of ["/api/clause-review","/api/integrations/drive","/api/review-jobs"]) assert.equal((await fetch(origin+path)).status,401,path);
    const owner=await signIn("Business"), other=await signIn("Business");
    // Check permissions on every request, including changes during a session.
    for (const path of ["/admin", "/super-admin"]) {
        const page = await owner.request(path);
        assert.equal(page.headers.get("location"), "/assistant");
        assert.equal(page.headers.get("x-frame-options"), "DENY");
        assert.match(page.headers.get("cache-control"), /no-store/);
    }
    assert.equal((await owner.request("/api/admin/overview")).status,403);
    await sql`update user_profiles set role='admin' where user_id=${owner.user.id}`;
    assert.equal((await owner.request("/admin")).status,200);
    assert.equal((await owner.request("/super-admin")).headers.get("location"),"/assistant");
    assert.equal((await owner.request("/api/admin/system-config")).status,403);
    await sql`update user_profiles set role='super_admin' where user_id=${owner.user.id}`;
    assert.equal((await owner.request("/super-admin")).status,200);
    assert.equal((await owner.request("/api/admin/system-config")).status,200);
    for (const [method,path] of [["POST","/api/admin/accounts"],["PATCH","/api/admin/users/"+other.user.id],
        ["PATCH","/api/admin/accounts/"+other.user.id],["DELETE","/api/admin/accounts/"+owner.user.id]]) {
        for (const headers of [{origin:"https://untrusted.invalid"},{origin:"null"},{"sec-fetch-site":"cross-site"}]) {
            assert.equal((await owner.request(path,{method,headers})).status,403);
        }
    }
    assert.equal((await owner.request("/api/admin/accounts/"+owner.user.id,json("PATCH",{role:"user"}))).status,400);
    await sql`update user_profiles set role='user' where user_id=${owner.user.id}`;
    assert.equal((await owner.request("/api/admin/system-config")).status,403);

    const clause={provider:"ollama",excerpt:"Synthetic payment clause",instruction:"Clarify timing",consent:true};
    assert.equal((await owner.request("/api/clause-review",json("POST",{...clause,consent:false}))).status,400);
    const revision=await owner.request("/api/clause-review",json("POST",clause));
    assert.equal(revision.status,200);assert.equal((await revision.json()).suggestion,"Synthetic proposed clause.");
    assert.equal(providerCalls,1);
    const explorer = await signIn("Free");
    const trial = (action, code) => explorer.request("/api/billing/trial", json("POST", { action, code }));
    assert.equal((await explorer.request("/api/clause-review", json("POST", clause))).status, 402);
    assert.equal((await trial("send")).status, 200);
    assert.equal((await trial("send")).status, 429);
    assert.equal((await trial("verify", "000000")).status, 400);
    const activation = await trial("verify", deliveredCodes.get(explorer.email));
    assert.equal(activation.status, 200);
    assert.equal((await activation.json()).tier, "Explorer");
    assert.equal((await trial("verify", deliveredCodes.get(explorer.email))).status, 409);
    for (const expected of [200, 200, 402]) {
        const response = await explorer.request("/api/clause-review", json("POST", clause));
        assert.equal(response.status, expected, "Explorer monthly limit");
    }
    const available = async () => (await (await explorer.request("/api/user/profile")).json()).creditsRemaining;
    assert.equal(await available(), 0);
    await sql`update user_profiles set credits_reset_date = now() - interval '1 day' where user_id = ${explorer.user.id}`;
    const renewed = await (await explorer.request("/api/user/profile")).json();
    assert.equal(renewed.creditsRemaining, 2);
    assert.equal(renewed.monthlyAiLimit, 2);
    assert.ok(Date.parse(renewed.creditsResetDate) > Date.now());
    assert.equal((await explorer.request("/api/clause-review", json("POST", clause))).status, 200);
    assert.equal(await available(), 1);
    const [usage]=await sql`select message_credits_used from user_profiles where user_id=${owner.user.id}`;assert.equal(usage.message_credits_used,1);
    assert.equal((await owner.request("/api/clause-review",json("POST",{...clause,provider:"openrouter",model:"vendor/model"}))).status,402);
    assert.equal((await owner.request("/api/user/api-keys/openrouter",json("PUT",{apiKey:"synthetic-test-only"}))).status,200);
    assert.equal((await (await owner.request("/api/clause-review")).json()).openrouter,true);
    assert.equal((await (await other.request("/api/clause-review")).json()).openrouter,false);
    const [key]=await sql`select encrypted_key from user_api_keys where user_id=${owner.user.id} and provider='openrouter'`;
    assert.notEqual(key.encrypted_key,"synthetic-test-only");
    assert.equal((await owner.request("/api/user/api-keys/openrouter",{method:"DELETE"})).status,200);
    assert.equal((await (await owner.request("/api/integrations/drive")).json()).configured,true);
    const payload={requestId:randomUUID(),title:"Fixture",party:"buyer",jurisdiction:"sample",excerpt:"A synthetic contract excerpt.",consent:true};
    const job=await owner.request("/api/review-jobs",json("POST",payload));assert.equal(job.status,202);
    const {id}=await job.json();
    assert.equal((await (await owner.request("/api/review-jobs",json("POST",payload))).json()).id,id);
    assert.equal((await other.request("/api/review-jobs",json("PATCH",{id,action:"cancel"}))).status,409);
    assert.equal((await owner.request("/api/review-jobs",json("PATCH",{id,action:"cancel"}))).status,200);
    const [chat]=await sql`insert into chats(user_id,title) values(${owner.user.id},'Fixture chat') returning id`;
    await sql`insert into chat_messages(chat_id,role,content) values(${chat.id},'user','"Fixture"'::jsonb)`;
    await sql`insert into chat_messages(chat_id,role,content) values(${chat.id},'assistant',
        ${sql.json([{type:"doc_read",filename:"Prior fixture.docx"}])})`;
    const verifier=randomBytes(32).toString("base64url"), challenge=createHash("sha256").update(verifier).digest("base64url");
    const consent=await owner.request("/api/word/session",json("POST",{action:"authorize",challenge}));
    assert.equal(consent.status,200);
    const code=(await consent.json()).code;
    const exchange=v=>fetch(origin+"/api/word/session",{...json("POST",{action:"exchange",code,verifier:v}),headers:{origin,"content-type":"application/json"}});
    assert.equal((await exchange(randomBytes(32).toString("base64url"))).status,401);
    const exchanged=await exchange(verifier);assert.equal(exchanged.status,200);
    const token=(await exchanged.json()).token;
    assert.equal((await exchange(verifier)).status,401);
    const scoped={headers:{authorization:"Bearer "+token,origin}};
    assert.equal((await fetch(origin+"/api/clause-review",scoped)).status,200);
    assert.equal((await fetch(origin+"/api/review-jobs",scoped)).status,401);
    assert.equal((await fetch(origin+"/api/word/session",{...scoped,method:"DELETE"})).status,200);
    assert.equal((await fetch(origin+"/api/clause-review",scoped)).status,401);
    const prompt={model:"ollama-local",chat_id:chat.id,request_id:randomUUID(),messages:[
        {role:"user",content:"Fixture"},{role:"assistant",content:""},{role:"user",content:"Summarize the synthetic clause."}]};
    const stream=await owner.request("/api/chat",json("POST",prompt));
    assert.equal(stream.status,200);
    const output=await stream.text();
    const deltas=output.split("\n").filter(line=>line.startsWith("data: {")).map(line=>JSON.parse(line.slice(6)));
    assert.equal(deltas.filter(event=>event.type==="content_delta").map(event=>event.text).join(""),"Synthetic streaming answer.");
    assert.match(output,/\[DONE\]/);
    assert.ok(priorToolActivity,"The follow-up sees the preceding assistant turn's document activity");
    assert.equal((await owner.request("/api/chat",json("POST",prompt))).status,409);
    const [saved]=await sql`select generation_state from chat_messages where request_id=${prompt.request_id}`;
    assert.equal(saved.generation_state,"completed");
    const path="/api/chat/"+chat.id;
    assert.equal((await other.request(path,{method:"DELETE"})).status,404);
    assert.equal((await (await owner.request(path)).json()).messages.length,4);
    const partial=await other.request("/api/chat",json("POST",{
        model:"ollama-local",messages:[{role:"user",content:"interrupt-stream-fixture"}]}));
    assert.equal(partial.status,200);
    const interruptedOutput=await partial.text();
    assert.doesNotMatch(interruptedOutput,/\[DONE\]/);
    const interruptedEvents=interruptedOutput.split("\n").filter(line=>line.startsWith("data: {")).map(line=>JSON.parse(line.slice(6)));
    assert.equal(interruptedEvents.at(-1).type,"error");
    const partialChatId=interruptedEvents.find(event=>event.type==="chat_id").chatId;
    const restored=await (await other.request("/api/chat/"+partialChatId)).json();
    assert.equal(restored.generation,"interrupted");
    assert.deepEqual(restored.messages.at(-1).content,[{type:"content",text:"Partial synthetic answer."}]);
    const [project]=await sql`insert into projects(user_id,name) values(${owner.user.id},'Synthetic project') returning id`;
    const {exerciseUI,exerciseProjectWorkflowUI}=await import("./test-integration-ui.mjs");
    await exerciseUI(origin,owner.cookies,project.id,chat.id,google,sql,{email:owner.email,password},explorer.cookies,deliveredCodes);
    assert.equal((await owner.request(path,{method:"DELETE"})).status,200);
    assert.equal((await owner.request(path)).status,404);
    const team=await owner.request("/api/projects/"+project.id+"/chat",json("POST",{
        model:"ollama-local",messages:[{role:"user",content:"/review-team Check the synthetic fixture"}]}));
    assert.equal(team.status,200);
    assert.match(await team.text(),/\[DONE\]/);
    assert.ok(reviewerRead,"Child reviewer read its assigned test document");
    assert.ok(parentReceivedBrief,"Parent received the reviewer brief");
    const exported=await owner.request("/api/projects/"+project.id+"/integrity");
    assert.equal(exported.status,200);
    const snapshot=await exported.json();
    assert.equal(snapshot.manifest.documents.length,1);
    assert.equal(snapshot.manifest.documents[0].filename,"Fixture.docx");
    const [readyDoc] = await sql`select id from documents where project_id=${project.id}`;
    const [incompleteDoc] = await sql`insert into documents(user_id,project_id,filename)
        values(${other.user.id},${project.id},'Incomplete fixture.pdf') returning id`;
    const download = (account, ids) => account.request("/api/single-documents/download-zip",json("POST",{document_ids:ids}));
    assert.equal((await download(owner,[readyDoc.id])).status,200);
    assert.equal((await download(owner,[readyDoc.id,null])).status,400);
    assert.equal((await download(owner,[readyDoc.id,incompleteDoc.id])).status,409);
    assert.equal((await download(owner,[readyDoc.id,randomUUID()])).status,404);
    assert.equal((await download(other,[readyDoc.id])).status,404);
    const removeFixture = account => account.request("/api/single-documents/"+incompleteDoc.id,{method:"DELETE"});
    assert.equal((await owner.request("/api/single-documents",{method:"DELETE"})).status,400);
    assert.equal((await removeFixture(owner)).status,403,"Project owner cannot delete another creator's document");
    assert.equal((await removeFixture(other)).status,204,"The creator can delete their document");
    assert.equal((await removeFixture(other)).status,404);
    assert.equal((await other.request("/api/projects/"+project.id+"/integrity")).status,404);
    assert.equal((await other.request("/api/clause-review",json("POST",{...clause,instruction:"truncate-fixture"}))).status,422);
    const invoice = await owner.request("/api/billing/moyasar/checkout", {
        method:"POST", body:new URLSearchParams({plan:"business", locale:"en"})
    });
    assert.equal(invoice.status,303);
    const hosted = new URL(invoice.headers.get("location"));
    assert.equal(hosted.hostname,"fixture.invalid");
    const invoiceId = hosted.pathname.split("/").pop();
    for (let attempt = 0; attempt < 2; attempt++) {
        const callback = await owner.request("/api/billing/moyasar/callback",json("POST",{id:invoiceId}));
        assert.equal(callback.status,200);
    }
    const status = await (await owner.request("/api/billing/status")).json();
    assert.equal(status.invoices.length,1);
    assert.equal(status.invoices[0].amount,9900);
    assert.equal(status.invoices[0].reference,invoiceId);
    assert.equal(status.status,"active");
    assert.deepEqual((await (await other.request("/api/billing/status")).json()).invoices,[]);
    for (const [plan, tier, limit] of [["business", "Business", 10], ["founder_pro", "Founder Pro", 110]]) {
        const buyer = await signIn();
        await sql`update user_profiles set message_credits_used = 2, credits_reset_date = now() + interval '7 days' where user_id = ${buyer.user.id}`;
        const checkout = await buyer.request("/api/billing/moyasar/checkout", {
            method: "POST", body: new URLSearchParams({ plan, locale: "en" }),
        });
        assert.equal(checkout.status, 303);
        const id = new URL(checkout.headers.get("location")).pathname.split("/").pop();
        const returned = await buyer.request("/api/billing/moyasar/callback?locale=en&id=" + randomUUID() + "&invoice_id=" + id);
        assert.equal(returned.status, 303);
        assert.equal(returned.headers.get("location"), origin + "/en/subscription?payment=success&plan=" + plan);
        const profile = await (await buyer.request("/api/user/profile")).json();
        assert.equal(profile.tier, tier);
        assert.equal(profile.monthlyAiLimit, limit);
        assert.equal(profile.creditsRemaining, limit);
        await sql`update user_profiles set message_credits_used = 1 where user_id = ${buyer.user.id}`;
        const retry = await buyer.request("/api/billing/moyasar/callback", json("POST", { id }));
        assert.equal(retry.status, 200);
        assert.equal((await (await buyer.request("/api/user/profile")).json()).creditsRemaining, limit - 1);
        const billing = async () => (await buyer.request("/api/billing/status")).json();
        const account = async () => (await buyer.request("/api/user/profile")).json();
        assert.equal((await billing()).invoices.length, 1);
        await sql`update subscriptions set current_period_end = '2099-01-31T10:00:00Z' where user_id = ${buyer.user.id}`;
        const renewal = await buyer.request("/api/billing/moyasar/checkout", {
            method: "POST", body: new URLSearchParams({ plan, locale: "en" }),
        });
        const renewalId = new URL(renewal.headers.get("location")).pathname.split("/").pop();
        const settle = () => buyer.request("/api/billing/moyasar/callback", json("POST", { id: renewalId }));
        assert.equal((await settle()).status, 200);
        assert.equal((await settle()).status, 200);
        const extended = await billing();
        assert.equal((await fetch(origin + "/api/internal/renewal-reminders", {method:"POST"})).status, 404);
        await sql`update users set email_verified_at = now() where id = ${buyer.user.id}`;
        await sql`update subscriptions set current_period_end = now() + interval '7 days' where provider_invoice_id = ${id}`;
        assert.equal(await remind(), 0); // superseded invoice
        for (const days of [7, 1]) {
            await sql`update subscriptions set current_period_end = now() + ${days}::integer * interval '1 day' where provider_invoice_id = ${renewalId}`;
            const counts = await Promise.all([remind(), remind()]);
            assert.equal(counts[0] + counts[1], 1);
            assert.equal(await remind(), 0);
            const message = reminderEmails.at(-1);
            assert.equal(message.email, buyer.email);
            assert.ok(message.html.includes('/en/subscription?plan=' + plan));
            assert.ok(message.html.includes('agdlawai.com/subscription?plan=' + plan));
            assert.ok(message.subject.includes(days === 7 ? "7 days" : "24 hours"));
        }
        assert.equal(extended.currentPeriodEnd, "2099-02-28T10:00:00.000Z");
        assert.equal(extended.invoices.length, 2);
        assert.equal((await account()).creditsRemaining, limit - 1);
        await sql`update subscriptions set current_period_end = now() where user_id = ${buyer.user.id}`;
        assert.equal(await remind(), 0); // no notification until the tier actually changes
        const expired = await account();
        assert.equal(expired.expiredTier, tier);
        const deliveries = await Promise.all([remind(), remind()]);
        assert.equal(deliveries[0] + deliveries[1], 1);
        assert.equal(await remind(), 0);
        const expiryMail = reminderEmails.at(-1);
        assert.equal(expiryMail.email, buyer.email);
        assert.ok(expiryMail.subject.includes(tier + " subscription expired"));
        assert.ok(expiryMail.text.includes("free Explorer with 2 AI requests per month"));
        assert.ok(expiryMail.html.includes("عدت إلى باقة المستكشف المجانية"));
        assert.ok(expiryMail.html.includes('/en/subscription?plan=' + plan));
        assert.ok(expiryMail.html.includes('agdlawai.com/subscription?plan=' + plan));
        assert.equal(expired.tier, "Explorer");
        assert.equal(expired.monthlyAiLimit, 2);
        assert.equal(expired.creditsRemaining, 2);
        assert.equal((await billing()).status, "expired");
        assert.equal((await billing()).plan, "explorer");
        await sql`update user_profiles set message_credits_used = 1 where user_id = ${buyer.user.id}`;
        await settle();
        assert.equal((await account()).creditsRemaining, 1);
        assert.equal((await billing()).invoices.length, 2);
        assert.equal(await remind(), 0);
        const rejoin = await buyer.request("/api/billing/moyasar/checkout", {
            method: "POST", body: new URLSearchParams({ plan, locale: "en" }),
        });
        const newId = new URL(rejoin.headers.get("location")).pathname.split("/").pop();
        await buyer.request("/api/billing/moyasar/callback", json("POST", { id: newId }));
        assert.equal((await account()).expiredTier, null);
        assert.equal((await account()).tier, tier);
        assert.equal(await remind(), 0);
    }
    async function purchaseFounder(customer) {
        const invoice = await customer.request("/api/billing/moyasar/checkout", {
            method: "POST", body: new URLSearchParams({ plan: "founder_pro", locale: "en" }),
        });
        const location = new URL(invoice.headers.get("location"));
        assert.equal(location.hostname, "fixture.invalid");
        const id = location.pathname.split("/").pop();
        const callback = await customer.request("/api/billing/moyasar/callback", json("POST", { id }));
        assert.equal(callback.status, 200);
        const [profile] = await sql`select tier, monthly_ai_limit from user_profiles where user_id = ${customer.user.id}`;
        assert.equal(profile.tier, "Founder Pro");
        return profile.monthly_ai_limit;
    }
    assert.equal(await purchaseFounder(owner), 110);
    const oldFounder = await signIn("Founder Pro");
    assert.equal(await purchaseFounder(oldFounder), null);
    await sql`update user_profiles set monthly_ai_limit = 500 where user_id = ${oldFounder.user.id}`;
    assert.equal(await purchaseFounder(oldFounder), 500);
    await exerciseProjectWorkflowUI(origin, owner.cookies, project.id);
    for (const template of BUILT_IN_WORKFLOWS) {
        if (template.type === "tabular") {
            const response = await owner.request("/api/tabular-review", json("POST", {
                title: template.title, workflow_id: template.id, document_ids: [readyDoc.id], project_id: project.id,
            }));
            assert.equal(response.status, 200, template.id);
            const review = await response.json();
            const detail = await (await owner.request("/api/tabular-review/" + review.id)).json();
            assert.equal(detail.review.workflow_id, template.id);
            assert.deepEqual(detail.review.columns_config, template.columns_config);
            assert.ok(detail.documents.some(doc => doc.id === readyDoc.id));
        } else {
            const response = await owner.request("/api/chat", json("POST", { model: "ollama-local",
                project_id: project.id, messages: [{ role: "user", content: "Run the selected template",
                    workflow: { id: template.id, title: template.title } }] }));
            assert.equal(response.status, 200, template.id);
            const events = await response.text();
            assert.match(events, /\[DONE\]/);
            const created = events.split("\n").filter(line => line.startsWith("data: {"))
                .map(line => JSON.parse(line.slice(6))).find(event => event.type === "chat_id");
            const detail = await (await owner.request("/api/chat/" + created.chatId)).json();
            assert.equal(detail.messages[0].workflow.id, template.id);
            assert.ok(receivedWorkflowPrompts.has(template.id), template.id + " reached the model");
        }
    }

    const custom = await (await owner.request("/api/workflows", json("POST", {
        title: "Shared fixture", type: "tabular", columns_config: [{ index: 0, name: "Date", prompt: "Find the date" }],
    }))).json();
    const customPath = "/api/workflows/" + custom.id;
    await sql`update users set email_verified_at = now() where id = ${other.user.id}`;
    async function grant(allow_edit) {
        assert.equal((await owner.request(customPath + "/share", json("POST", { emails: [other.email], allow_edit }))).status, 204);
    }
    await grant(false);
    const shared = await (await other.request(customPath)).json();
    assert.equal(shared.is_owner, false);
    assert.equal(shared.allow_edit, false);
    assert.equal((await other.request(customPath, json("PATCH", { title: "Read-only fixture" }))).status, 404);
    await grant(true);
    assert.equal((await (await other.request("/api/workflows?type=tabular")).json()).find(w => w.id === custom.id).allow_edit, true);
    const edited = await (await other.request(customPath, json("PATCH", { title: "Edited fixture" }))).json();
    assert.equal(edited.title, "Edited fixture");
    assert.equal(edited.is_owner, false);
    const fromShared = await (await other.request("/api/tabular-review", json("POST", { title: "Shared run", workflow_id: custom.id }))).json();
    assert.equal(fromShared.workflow_id, custom.id);
    assert.deepEqual(fromShared.columns_config, custom.columns_config);
    const [share] = await (await owner.request(customPath + "/shares")).json();
    assert.equal((await owner.request(customPath + "/shares/" + share.id, { method: "DELETE" })).status, 204);
    assert.equal((await other.request(customPath)).status, 404);
    {
    // Isolated synthetic privacy tests: no external mail, provider calls or production data.
    for (const path of ["/privacy","/en/privacy","/account-deletion","/en/account-deletion"]) assert.equal((await fetch(origin+path)).status,200,path);
    const erasing=await signIn("Explorer");
    const unaffected=await signIn("Business");
    // Simulate an invoice created before the tracked-checkout migration.
    const legacyCheckout=await erasing.request("/api/billing/moyasar/checkout",{method:"POST",body:new URLSearchParams({plan:"business",locale:"en"})});
    const lateInvoice=new URL(legacyCheckout.headers.get("location")).pathname.split("/").pop();
    await sql`delete from account_checkout_attempts where user_id=${erasing.user.id}`;

    const before=(await sql`select tier,message_credits_used,monthly_ai_limit from user_profiles where user_id=${unaffected.user.id}`)[0];
    const [privateChat]=await sql`insert into chats(user_id,title) values(${erasing.user.id},'Synthetic deletion chat') returning id`;
    await sql`insert into chat_messages(chat_id,role,content) values(${privateChat.id},'user','"Private fixture"'::jsonb)`;
    const [privateProj]=await sql`insert into projects(user_id,name) values(${erasing.user.id},'Synthetic Private Project') returning id`;
    const [privateDoc]=await sql`insert into documents(user_id,project_id,filename) values(${erasing.user.id},${privateProj.id},'Synthetic document.pdf') returning id`;
    const key="documents/"+erasing.user.id+"/"+privateDoc.id+"/source.pdf";
    await sql`insert into document_versions(document_id,storage_path) values(${privateDoc.id},${key})`;
    const {mkdir,writeFile,stat}=await import("node:fs/promises");
    const path=(await import("node:path")).join(".next/standalone/.data/uploads",key);
    await mkdir((await import("node:path")).dirname(path),{recursive:true});
    await writeFile(path,"synthetic");
    assert.equal((await erasing.request("/api/user/account",{method:"DELETE"})).status,405);
    assert.equal((await erasing.request("/api/user/account",json("POST",{action:"confirm",code:"000000",confirm:true,receipt:"x".repeat(43)}))).status,400);
    const sentDeletion=await erasing.request("/api/user/account",json("POST",{action:"send"}));assert.equal(sentDeletion.status,200);
    const {receipt}=await sentDeletion.json();assert.equal(receipt.length,43);
    const realCode=deliveredCodes.get(erasing.email);assert.ok(realCode);
    assert.equal((await unaffected.request("/api/user/account",json("POST",{action:"confirm",code:realCode,confirm:true,receipt}))).status,400);
    assert.equal((await erasing.request("/api/user/account",json("POST",{action:"confirm",code:realCode,receipt,confirm:true}))).status,202);
    assert.equal((await erasing.request("/api/projects")).status,401);
    await assert.rejects(()=>sql`insert into chats(user_id,title) values(${erasing.user.id},'Late write')`,e=>e.code==="55000");
    const [pending]=await sql`select account_status from user_profiles where user_id=${erasing.user.id}`;assert.equal(pending.account_status,"deletion_pending");
    const status=async (r)=>await (await fetch(origin+"/api/user/account",{...json("POST",{action:"status",receipt:r}),headers:{"content-type":"application/json",origin}})).json();
    assert.equal((await status(receipt)).status,"queued");
    const worker=async()=>await fetch(origin+"/api/internal/account-erasure",{method:"POST",headers:{authorization:"Bearer "+workerSecret}});
    assert.equal((await fetch(origin+"/api/internal/account-erasure",{method:"POST"})).status,404);
    await sql`update account_erasure_requests set verified_at=now()-interval '31 minutes' where user_id=${erasing.user.id}`;
    const finished=await worker();assert.equal(finished.status,200);assert.equal((await finished.json()).result,"complete");
    assert.equal((await status(receipt)).status,"complete");
    for(let i=0;i<2;i++) assert.equal((await erasing.request("/api/billing/moyasar/callback",json("POST",{id:lateInvoice}))).status,422);
    const late=await sql`select amount_cents,needs_reconciliation from erased_account_invoices where invoice_id=${lateInvoice}`;
    assert.deepEqual(late.map(r=>({...r})),[{amount_cents:9900,needs_reconciliation:true}]);
    assert.equal((await sql`select * from subscriptions where user_id=${erasing.user.id}`).length,0);
    assert.equal((await sql`select * from users where id=${erasing.user.id}`).length,0);
    assert.equal((await sql`select * from chats where id=${privateChat.id}`).length,0);
    assert.equal((await sql`select * from documents where id=${privateDoc.id}`).length,0);
    await assert.rejects(()=>stat(path),e=>e.code==="ENOENT");
    assert.deepEqual((await sql`select tier,message_credits_used,monthly_ai_limit from user_profiles where user_id=${unaffected.user.id}`)[0],before);
    assert.equal((await (await worker()).json()).result,"idle");
    assert.equal((await erasing.request("/api/projects")).status,401);
    const sharedOwner=await signIn();
    const [sharedProject]=await sql`insert into projects(user_id,name,shared_with) values(${sharedOwner.user.id},'Shared fixture',${sql.json([unaffected.email])}) returning id`;
    const sr=await sharedOwner.request("/api/user/account",json("POST",{action:"send"}));const srReceipt=(await sr.json()).receipt;
    assert.equal((await sharedOwner.request("/api/user/account",json("POST",{action:"confirm",code:deliveredCodes.get(sharedOwner.email),receipt:srReceipt,confirm:true}))).status,202);
    await sql`update account_erasure_requests set verified_at=now()-interval '31 minutes' where user_id=${sharedOwner.user.id}`;
    assert.equal((await (await worker()).json()).result,"review");
    assert.equal((await status(srReceipt)).status,"review");
    assert.ok((await status(srReceipt)).reviewAt);
    assert.equal((await sql`select id from projects where id=${sharedProject.id}`).length,1);
    assert.equal((await unaffected.request("/api/admin/account-erasure")).status,403);
    // Existing revoked credentials cannot work again when a consented temporary handover is granted.
    const superReviewer=await signIn(); await sql`update user_profiles set role='super_admin' where user_id=${superReviewer.user.id}`;
    const handover=await superReviewer.request("/api/admin/account-erasure",json("POST",{userId:sharedOwner.user.id, action:"handover",basis:"Synthetic requester consent and handover review",reviewAt:new Date(Date.now()+86400000).toISOString()}));
    assert.equal(handover.status,200);
    await assert.rejects(()=>sql`insert into chats(user_id,title) values(${sharedOwner.user.id},'Handover must not create content')`,e=>e.code==="55000");
    await assert.rejects(()=>sql`delete from projects where id=${sharedProject.id}`,e=>e.code==="55000");
    await sql`update projects set shared_with='[]'::jsonb where id=${sharedProject.id}`;
    await sql`update account_erasure_requests set review_at=now()-interval '1 minute' where user_id=${sharedOwner.user.id}`;
    assert.equal((await worker()).status,200);
    assert.equal((await sql`select account_status from user_profiles where user_id=${sharedOwner.user.id}`)[0].account_status,"deletion_pending");

    assert.equal((await sharedOwner.request("/api/projects")).status,401);
    assert.equal((await superReviewer.request("/api/admin/account-erasure",json("POST",{userId:sharedOwner.user.id,action:"retry"}))).status,400);

    console.log("Verified privacy flow, stale session denial, exact file erasure, replay, sharing review, and unaffected accounts.");
    }
    console.log("All built-in assistant prompts and tabular schemas, persisted source IDs and shared permissions passed.");
    console.log("Passed sign-in, tenant isolation, clause revision, private key storage, quota accounting, Drive configuration, durable job controls and chat deletion.");
} finally {
    server.kill(); localModel.close(); google.close(); await sql.end();
}
