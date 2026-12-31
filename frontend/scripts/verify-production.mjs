import assert from "node:assert/strict";
import {setTimeout as delay} from "node:timers/promises";
import {readdir,readFile} from "node:fs/promises";
const target = "https://agdlawai.com";
const ref = process.env.GITHUB_SHA;
const migrations = (await readdir(new URL("../drizzle/",import.meta.url))).filter(n=>/^\d{4}_[a-z_]+\.sql$/.test(n)).sort();
const get = path => fetch(target+path,{cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(12000)});
async function check() {
    const health = await get("/api/health");
    assert.equal(health.status,200,"Health HTTP " + health.status);
    const data = await health.json();
    console.log("Public health", {version:data.version,database:data.database,migrations:data.migrations,latest:data.latestMigration,revision:data.revision,origin:health.headers.get("x-agd-origin")});
    assert.equal(data.database,"postgres","Private PostgreSQL not confirmed");
    assert.equal(data.latestMigration,migrations.at(-1),"Latest migration mismatch");
    assert.equal(data.migrations,migrations.length,"Applied migration count mismatch");
    assert.ok(ref && data.revision === ref,"Production revision differs or is unavailable");
    assert.equal(health.headers.get("x-agd-origin"),"coolify","Cloudflare origin handoff not confirmed");
    const providers = await (await get("/api/auth/providers")).json();
    assert.equal(providers.credentials?.type, "credentials", "Password sign-in missing");
    if (providers.google) {
        assert.equal(providers.google.type, "oidc");
        assert.equal(providers.google.callbackUrl, target + "/api/auth/callback/google");
    }
    console.log("Google sign-in provider", providers.google ? "configured" : "awaiting web client");
    for (const path of ["/login", "/signup", "/en/login", "/en/signup", "/privacy", "/en/privacy", "/account-deletion", "/en/account-deletion"]) {
        assert.equal((await get(path)).status, 200, path);
    }
    const landing = await get("/");
    assert.equal(landing.status,200);
    assert.match(await landing.text(),/wg3\.wasfai\.com/i);
    for(const path of ["/api/review-jobs","/api/clause-review","/api/integrations/drive"]) assert.equal((await get(path)).status,401,path);
    for(const path of ["word/manifest.xml","word/taskpane.js","drive/import.js"]) {
        const res = await get("/"+path);
        assert.equal(res.status,200,path);
        assert.equal(await res.text(),await readFile(new URL("../public/"+path,import.meta.url),"utf8"),path+" content differs");
    }
}
async function inspectRoute(url){
    try {
        const r=await fetch(url,{cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(12000)});
        const health=r.headers.get("content-type")?.includes("application/json") ? await r.json() : {};
        console.log(url,{http:r.status,edge:r.headers.get("server"),origin:r.headers.get("x-agd-origin"),database:health.database,revision:health.revision,migration:health.latestMigration});
    } catch(err) { console.log(url,err.cause?.code || err.name); }
}
await inspectRoute("https://agd-origin.wasfai.com/api/health");
await inspectRoute(target+"/api/health");
// Coolify builds on the origin while the previous healthy revision continues serving traffic.
const rolloutDeadline = Date.now() + 10 * 60_000;
while (true) {
    try {
        await check();
        console.log("Public release checks passed");
        break;
    } catch (err) {
        console.log("Release check:", err.message);
        const remaining = rolloutDeadline - Date.now();
        if (remaining <= 0) throw err;
        await delay(Math.min(20_000, remaining));
    }
}

async function verifyCustomer() {
    const email=process.env.AGD_SMOKE_EMAIL, password=process.env.AGD_SMOKE_PASSWORD;
    if (!email || !password) {
        console.log("::warning::Public release verified. Authenticated production smoke requires the designated AGD test account.");
        return;
    }
    const cookies=new Map();
    async function request(path,options={}) {
        const response=await fetch(target+path,{...options,redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(15000),
            headers:{...options.headers,origin:target,cookie:[...cookies.values()].join("; ")}});
        for(const cookie of response.headers.getSetCookie()) {
            const pair=cookie.split(";")[0]; cookies.set(pair.slice(0,pair.indexOf("=")),pair);
        }
        return response;
    }
    const csrf=await request("/api/auth/csrf");
    assert.equal(csrf.status,200);
    const {csrfToken}=await csrf.json();
    const signIn=await request("/api/auth/callback/credentials",{method:"POST",body:new URLSearchParams({email,password,csrfToken,callbackUrl:target})});
    assert.ok([200,302,303].includes(signIn.status),"Test account login rejected");
    const session=await (await request("/api/auth/session")).json();
    assert.ok(session.user?.email?.toLowerCase()===email.toLowerCase(),"Test account session missing");
    for(const path of ["/api/user/profile","/api/billing/status","/api/review-jobs","/api/clause-review","/api/integrations/drive","/api/contract-reminders"]) {
        assert.equal((await request(path)).status,200,path);
    }
    const title="Synthetic release check "+crypto.randomUUID();
    const fields={title,party:"Test",jurisdiction:"Test",preferred:"Synthetic text",unacceptable:"",fallback:""};
    const body=(method,data)=>({method,headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
    const created=await request("/api/playbooks",body("POST",fields));assert.equal(created.status,201);
    const row=await created.json();assert.equal(row.title,title);assert.match(row.id,/^[0-9a-f-]{36}$/i);
    const path="/api/playbooks?id="+row.id;
    try {
        const read=await request(path);assert.equal(read.status,200);assert.equal((await read.json()).title,title);
        assert.equal((await request(path,body("PATCH",{...fields,preferred:"Updated fixture"}))).status,200);
    } finally {
        assert.equal((await request(path,{method:"DELETE"})).status,200,"Synthetic playbook cleanup");
    }
    assert.equal((await request(path)).status,404);
    console.log("Authenticated production test passed for sign-in, profile, subscriptions, review and provider access, reminders, and playbook create/read/update/delete.");
}
await verifyCustomer();
