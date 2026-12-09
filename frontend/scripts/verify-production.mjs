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
for(let i=0;i<12;i++){
    try { await check(); console.log("Public release checks passed"); break; }
    catch(err) { console.log("Release check:",err.message); if(i===11) throw err; await delay(20000); }
}
