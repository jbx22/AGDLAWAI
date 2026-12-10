import assert from "node:assert/strict";
import {createServer} from "node:http";
import {spawn} from "node:child_process";
import {createHash,randomBytes,randomUUID,scryptSync} from "node:crypto";
import {setTimeout as delay} from "node:timers/promises";
import postgres from "postgres";
import {startGoogleFixture} from "./fixtures/google-oidc.mjs";

const dsn = new URL(process.env.DATABASE_URL);
if (dsn.hostname !== "127.0.0.1" || dsn.pathname !== "/agd_test") throw Error("Disposable CI database required");
const sql = postgres(dsn.toString(),{max:2,prepare:false});
const origin = "http://localhost:3411";
const password = randomBytes(18).toString("hex");
let providerCalls = 0, reviewerRead = false, parentReceivedBrief = false;
let priorToolActivity = false;
const localModel = createServer(async(req,res) => {
    const chunks = [];
    for await(const chunk of req) chunks.push(chunk);
    const data = JSON.parse(Buffer.concat(chunks).toString());
    assert.equal(req.url,"/v1/chat/completions");
    assert.equal(data.model,"ci-model");
    providerCalls++;
    if (data.stream) {
        res.writeHead(200,{"content-type":"text/event-stream"});
        const names = data.tools?.map(tool=>tool.function.name) ?? [];
        let delta = {content:"Synthetic streaming answer."};
        const call=(name,input)=>({tool_calls:[{index:0,id:randomUUID(),type:"function",function:{name,arguments:JSON.stringify(input)}}]});
        const last=data.messages.at(-1);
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
    AGD_BACKGROUND_REVIEW_ENABLED:"true",AGD_REVIEW_WORKER_SECRET:randomBytes(32).toString("hex"),
    AUTH_GOOGLE_ID:google.clientId,AUTH_GOOGLE_SECRET:google.clientSecret,AGD_TEST_GOOGLE_ORIGIN:google.origin,
    AGD_DRIVE_CLIENT_ID:"ci-public-client",AGD_DRIVE_PROJECT_NUMBER:"123",AGD_DRIVE_BROWSER_KEY:"ci-browser-key",
    AGD_OLLAMA_URL:"http://127.0.0.1:"+localModel.address().port,AGD_OLLAMA_MODEL:"ci-model"
}});
async function signIn() {
    const email = randomUUID()+"@example.invalid", salt = randomBytes(16).toString("hex");
    const hash = "scrypt:"+scryptSync(password,salt,64).toString("hex");
    const [user] = await sql`insert into users(email,password_hash,password_salt) values(${email},${hash},${salt}) returning id`;
    await sql`insert into user_profiles(user_id,tier) values(${user.id},'Explorer')`;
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
    const owner=await signIn(), other=await signIn();
    const clause={provider:"ollama",excerpt:"Synthetic payment clause",instruction:"Clarify timing",consent:true};
    assert.equal((await owner.request("/api/clause-review",json("POST",{...clause,consent:false}))).status,400);
    const revision=await owner.request("/api/clause-review",json("POST",clause));
    assert.equal(revision.status,200);assert.equal((await revision.json()).suggestion,"Synthetic proposed clause.");
    assert.equal(providerCalls,1);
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
    const {exerciseUI}=await import("./test-integration-ui.mjs");
    await exerciseUI(origin,owner.cookies,project.id,chat.id,google,sql,{email:owner.email,password});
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
    assert.equal(status.invoices[0].amount,11000);
    assert.equal(status.invoices[0].reference,invoiceId);
    assert.equal(status.status,"active");
    assert.deepEqual((await (await other.request("/api/billing/status")).json()).invoices,[]);
    console.log("Passed sign-in, tenant isolation, clause revision, private key storage, quota accounting, Drive configuration, durable job controls and chat deletion.");
} finally {
    server.kill(); localModel.close(); google.close(); await sql.end();
}
