import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {Document, Packer, Paragraph} from "docx";
import {exerciseGoogleAuth} from "./fixtures/google-oidc.mjs";

const toolPaths=["compare-pdf","redact-pdf","merge"].map(slug=>"https://pdf.wasfai.com/tools/"+slug+"/");

function launchBrowser() {
    const require=createRequire(process.env.AGD_UI_RUNNER+"/package.json");
    const {chromium}=require("playwright-core");
    return chromium.launch({channel:"chrome",headless:true});
}

async function restoreCookies(context, cookies, origin) {
    await context.addCookies([...cookies.values()].map(pair=>{
            const i=pair.indexOf("=");return {url:origin,name:pair.slice(0,i),value:pair.slice(i+1)};
        }));
}

async function assertArabicFont(page, selector) {
    await page.locator(selector).first().waitFor({state:"visible"});
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const client = await page.context().newCDPSession(page);
    try {
        await client.send("DOM.enable");
        await client.send("CSS.enable");
        const {root} = await client.send("DOM.getDocument");
        const {nodeId} = await client.send("DOM.querySelector", {nodeId: root.nodeId, selector});
        const {fonts} = await client.send("CSS.getPlatformFontsForNode", {nodeId});
        // Chromium reports static font names such as "Almarai Bold" on some platforms.
        const almarai = /^Almarai(?:[ -](?:Light|Regular|Bold|ExtraBold))?$/i;
        assert.ok(fonts.some(font => font.isCustomFont && almarai.test(font.familyName) && font.glyphCount > 0),
            `Expected Almarai at ${new URL(page.url()).pathname} ${selector}, found ${fonts.map(f => f.familyName).join(", ")}`);
    } finally {
        await client.detach();
    }
}

async function exercisePasswordLogin(browser, origin, credentials) {
    for (const [login, callback, target] of [
        ["/login", "/login", "/assistant"],
        ["/en/login", "/en/subscription?plan=business", "/en/subscription?plan=business"],
    ]) {
        const context = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
        try {
            const page = await context.newPage();
            await page.goto(origin + login + "?callbackUrl=" + encodeURIComponent(callback));
            await page.locator("#email").fill(credentials.email);
            await page.locator("#password").fill("incorrect-fixture-password");
            await page.locator('button[type="submit"]').tap();
            await page.locator('form [role="alert"]').waitFor();
            // Autofill can change the DOM value without firing a React change event.
            await page.locator("#password").evaluate((input, password) => { input.value = password; }, credentials.password);
            await page.locator('button[type="submit"]').tap();
            await page.waitForURL(origin + target);
            const session = await (await context.request.get(origin + "/api/auth/session")).json();
            assert.equal(session.user?.email, credentials.email);
            if (target === "/assistant") {
                await page.locator("#workspace-sidebar").waitFor({state:"attached"});
                await page.goto(origin + "/login?callbackUrl=" + encodeURIComponent("/api/auth/session"));
                await page.waitForURL(origin + "/assistant");
                const secondTab = await context.newPage();
                let sessionReads = 0;
                secondTab.on("request", req => {
                    if (new URL(req.url()).pathname === "/api/auth/session") sessionReads++;
                });
                await secondTab.goto(origin + "/assistant");
                await secondTab.locator("#workspace-sidebar").waitFor({state:"attached"});
                await secondTab.waitForLoadState("networkidle");
                assert.ok(sessionReads <= 2, "Opening the workspace repeatedly fetched the session");
                await page.locator('button[aria-controls="workspace-sidebar"]').tap();
                await page.getByRole("button", { name: "تسجيل الخروج / Log out", exact: true }).tap();
            } else {
                await page.getByRole("button", { name: "Log out", exact: true }).tap();
            }
            await page.waitForURL(origin + login);
            const signedOut = await (await context.request.get(origin + "/api/auth/session")).json();
            assert.ok(!signedOut?.user);
            await page.goto(origin + "/assistant");
            await page.getByRole("heading", { name: "الرجاء تسجيل الدخول" }).or(page.locator("#email")).first().waitFor();
            assert.equal((await context.request.get(origin + "/api/user/profile")).status(), 401);
        } finally {
            await context.close();
        }
    }
}

async function exerciseLastRequest(browser, origin, cookies) {
    const context = await browser.newContext({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true });
    try {
        await restoreCookies(context, cookies, origin);
        await context.addInitScript(() => localStorage.setItem("mike.selectedModel", "ollama-local"));
        const page = await context.newPage();
        await page.goto(origin + "/assistant");
        await page.locator("dl").getByText("1 من 2", { exact: true }).waitFor();
        const notice = page.locator("#request-limit");
        assert.equal(await notice.count(), 0);
        await page.getByRole("button", { name: "English", exact: true }).tap();
        const input = page.locator("textarea").first();
        await input.fill("Summarize this synthetic clause.");
        await input.press("Enter");
        await page.waitForURL(url => url.pathname.startsWith("/assistant/chat/"));
        await notice.getByText(/used all your monthly AI requests/).waitFor();
        const profile = await (await context.request.get(origin + "/api/user/profile")).json();
        assert.equal(profile.creditsRemaining, 0);
        assert.equal(await notice.locator("time").getAttribute("datetime"), profile.creditsResetDate);
        await notice.getByRole("link", { name: "Upgrade plan" }).tap();
        await page.waitForURL(origin + "/en/subscription");
        await page.goto(origin + "/assistant");
        await notice.getByRole("link", { name: "ترقية الباقة" }).waitFor();
        await input.fill("Keep this draft");
        await input.press("Enter");
        assert.equal(await input.inputValue(), "Keep this draft");
        assert.equal(await notice.locator("a").getAttribute("href"), "/subscription");
    } finally {
        await context.close();
    }
}

export async function exerciseUI(origin,cookies,projectId,chatId,google,sql,credentials,explorerCookies,deliveredCodes) {
    const browser = await launchBrowser();
    try {
        await exerciseLastRequest(browser, origin, explorerCookies);
        await exercisePasswordLogin(browser,origin,credentials);
        await exerciseGoogleAuth(browser,origin,google,sql,deliveredCodes);
        const context=await browser.newContext({viewport:{width:360,height:780},hasTouch:true,isMobile:true});
        const page=await context.newPage();
        const errors=[];
        page.on("pageerror",err=>errors.push(err.message));
        for (const [path, direction, side] of [["/", "rtl", "right"], ["/en", "ltr", "left"]]) {
            await page.goto(origin + path);
            const heading = page.locator("main h1").first();
            const style = await heading.evaluate(node => {
                const {direction, textAlign} = getComputedStyle(node);
                return {direction, textAlign};
            });
            assert.equal(style.direction, direction);
            assert.ok(["start", side].includes(style.textAlign), `Unexpected headline alignment at ${path}`);
        }
        await page.getByRole("searchbox").fill("الإثبات");
        await page.getByRole("search").getByRole("button", { name: "Search" }).tap();
        await page.waitForURL(url => url.pathname === "/legal-resources" && url.searchParams.get("q") === "الإثبات");
        await page.waitForFunction(() => document.querySelector("#law-search")?.value === "الإثبات");
        await page.getByRole("link", { name: "نظام الإثبات", exact: true }).waitFor();
        await page.goto(origin + "/en");
        await page.getByRole("button", {name:"Menu",exact:true}).tap();
        await page.getByRole("link", {name:"Pricing",exact:true}).tap();
        assert.equal(new URL(page.url()).hash, "#pricing");
        await page.locator("#pricing article").last().getByRole("link").tap();
        await page.waitForURL("**/en/contact?topic=enterprise");
        await page.waitForFunction(() => document.querySelector("select")?.value === "Enterprise inquiry");
        for (const prefix of ["", "/en"]) {
            for (const route of ["/signup","/login","/terms","/privacy","/subscription","/contact"]) {
                const response = await page.goto(origin + prefix + route);
                assert.equal(response.status(),200);
                assert.equal(new URL(page.url()).pathname, prefix + route);
                assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route + " overflow");
            }
        }
        await restoreCookies(context, cookies, origin);
        await page.goto(origin + "/projects");
        const openSidebar = page.getByRole("button", {name:"Open sidebar",exact:true});
        await openSidebar.tap();
        await page.locator("#workspace-sidebar").getByRole("link", {name:"Subscription",exact:true}).tap();
        await page.waitForURL("**/subscription");
        await page.getByRole("button",{name:"تحديث",exact:true}).tap();
        await page.getByText("لا توجد فواتير مدفوعة لهذا الحساب.").waitFor();
        await page.goto(origin + "/en/support");
        await page.getByRole("heading", { name: "Support", exact: true }).waitFor();
        await page.getByRole("button", { name: /Report a problem/ }).tap();
        await page.getByLabel("Link to the issue (optional)").waitFor();
        assert.equal(await page.locator('img[src="/agd-courthouse.png"]').count(), 1);
        await page.goto(origin + "/support");
        await page.getByRole("heading", {name: "الدعم", exact: true}).waitFor();
        await page.getByRole("button", {name: /بلاغ عن مشكلة/}).click();
        await assertArabicFont(page, "h1");
        await page.route("https://appsforoffice.microsoft.com/**",route=>route.fulfill({contentType:"text/javascript",body:`
            window.officeFixture={clauses:["Synthetic selected clause","Synthetic selected clause"],selection:0,mode:"Off",applied:null,tracked:0};
            window.Office={HostType:{Word:"Word"},AsyncResultStatus:{Succeeded:"ok"},CoercionType:{Text:"text"},onReady:cb=>cb({host:"Word"}),
                context:{requirements:{isSetSupported:()=>true},document:{getSelectedDataAsync:(_,cb)=>
                    cb({status:"ok",value:officeFixture.clauses[officeFixture.selection]})}}};
            const wordRange=index=>({
                index, getRange(){return wordRange(index)}, get text(){return officeFixture.clauses[index]}, load(){},
                track(){officeFixture.tracked++}, untrack(){officeFixture.tracked--},
                compareLocationWith(other){return {value:index===other.index?"Equal":"Unrelated"}},
                insertText(text){officeFixture.clauses[index]=text;officeFixture.applied=index}
            });
            window.Word={ChangeTrackingMode:{off:"Off",trackAll:"TrackAll",trackMineOnly:"TrackMineOnly"},InsertLocation:{replace:"Replace"},
                LocationRelation:{equal:"Equal"},run:async (...args)=>args.at(-1)({sync:async()=>{},document:{load(){},
                    get changeTrackingMode(){return officeFixture.mode},getSelection(){return wordRange(officeFixture.selection)}}})};`}));
        await page.goto(origin+"/word/taskpane.html");
        await assertArabicFont(page, "h1");
        assert.equal(await page.locator("html").getAttribute("dir"),"rtl");
        for(const width of [360,390,768,1280]) {
            await page.setViewportSize({width,height:800});
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),"Word editor overflow at "+width);
        }
        await page.setViewportSize({width:390,height:800});
        await page.locator("#read").click();
        await page.locator("#provider").selectOption("ollama");
        assert.equal(await page.locator("#generate").isDisabled(),true);
        await page.locator("#confirm").check();
        await page.locator("#generate").click();
        await page.locator("#result").waitFor({state:"visible"});
        assert.equal(await page.locator("#suggestion").inputValue(),"Synthetic proposed clause.");
        await page.locator("#apply").click();
        await page.waitForFunction(()=>document.getElementById("status").textContent.includes("فعّل"));
        assert.equal(await page.evaluate(()=>officeFixture.applied),null);
        await page.evaluate(()=>{officeFixture.mode="TrackAll";officeFixture.selection=1;});
        await page.locator("#apply").click();
        await page.waitForFunction(()=>document.getElementById("status").textContent.includes("تغيّر"));
        assert.equal(await page.evaluate(()=>officeFixture.applied),null,"Another occurrence of the same text must be left intact");
        await page.evaluate(()=>{
            officeFixture.selection=0;officeFixture.clauses[0]="Changed selection";
            document.getElementById("status").textContent="";
        });
        await page.locator("#apply").click();
        await page.waitForFunction(()=>document.getElementById("status").textContent.includes("تغيّر"));
        assert.equal(await page.evaluate(()=>officeFixture.applied),null,"Edited source text must be left intact");
        await page.evaluate(()=>{officeFixture.clauses[0]="Synthetic selected clause";});
        await page.locator("#apply").click();
        await page.waitForFunction(()=>officeFixture.applied===0 && officeFixture.tracked===0);
        assert.deepEqual(await page.evaluate(()=>officeFixture.clauses),["Synthetic proposed clause.","Synthetic selected clause"]);
        const file=await Packer.toBuffer(new Document({sections:[{children:[new Paragraph("Synthetic contract fixture")]}]}));
        let tokenForwarded=false;
        page.on("request",request=>{ if(request.url().startsWith(origin) && request.headers().authorization==="Bearer fixture-drive-token") tokenForwarded=true; });
        await page.route("https://accounts.google.com/gsi/client",route=>route.fulfill({contentType:"text/javascript",body:`
            window.google??={};google.accounts={oauth2:{initTokenClient(opts){window.driveScope=opts.scope;return {requestAccessToken(){opts.callback({access_token:"fixture-drive-token"})}}}}};`}));
        await page.route("https://apis.google.com/js/api.js",route=>route.fulfill({contentType:"text/javascript",body:`
            window.gapi={load:(name,opts)=>opts.callback()};window.google??={};google.picker={
              DocsView:class {setMimeTypes(){return this}},Action:{CANCEL:"cancel",PICKED:"picked",ERROR:"error"},
              PickerBuilder:class {addView(){return this}setOAuthToken(){return this}setDeveloperKey(){return this}setAppId(){return this}setOrigin(){return this}
              setCallback(cb){this.cb=cb;return this}build(){return this}setVisible(){this.cb({action:window.pickerAction || "picked",docs:[{id:"fixture",name:"Fixture",mimeType:"application/vnd.google-apps.document"}]})}}
            };`}));
        await page.route("https://www.googleapis.com/drive/v3/files/fixture/**",route=>route.fulfill({status:200,contentType:"application/octet-stream",body:file}));
        const googleSdkRequest=page.waitForRequest("https://apis.google.com/js/api.js");
        await page.goto(origin+"/drive/import.html?project="+projectId);
        await assertArabicFont(page, "h1");
        assert.equal(await (await googleSdkRequest).headerValue("referer"),origin+"/");
        await page.evaluate(()=>{ window.pickerAction="error"; });
        await page.locator("#choose").click();
        assert.match(await page.locator("#status").textContent(),/أعد المحاولة/);
        assert.equal(await page.locator("#import").isDisabled(),true);
        await page.evaluate(()=>{ window.pickerAction="picked"; });
        const uploadUrl=origin+"/api/projects/"+projectId+"/documents";
        for (const reply of [
            {status:200,contentType:"text/html",body:"Sign in"},
            {status:201,json:{id:projectId,project_id:null,status:"ready"}},
        ]) {
            await page.route(uploadUrl,route=>route.fulfill(reply),{times:1});
            await page.locator("#choose").click();
            await page.locator("#import").click();
            await page.getByRole("status").filter({hasText:"راجع مستندات المشروع"}).waitFor();
            assert.equal(await page.locator("#import").isDisabled(),true);
        }
        await page.locator("#choose").click();
        assert.equal(await page.evaluate(()=>window.driveScope),"https://www.googleapis.com/auth/drive.file");
        assert.equal(await page.locator("#name").textContent(),"Fixture");
        await page.locator("#import").click();
        await page.waitForFunction(()=>document.getElementById("status").textContent.includes("حُفظ"));
        assert.equal(tokenForwarded,false);
        assert.deepEqual(errors,[]);
        await context.route("https://wg3.wasfai.com/**",route=>route.fulfill({contentType:"text/html",body:`
          <script>
            const nonce=()=>location.hash.slice("#agd-import=".length);
            const peer=${JSON.stringify(origin)};
            addEventListener("message",event=>{
              if(event.origin!==peer||event.source!==opener||event.data.nonce!==nonce()||event.data.type!=="agd:pdf")return;
              if(new TextDecoder().decode(event.data.file).startsWith("%PDF-")) opener.postMessage({type:"wg3:received",nonce:nonce()},peer);
            });
            const ready=()=>{if(opener&&nonce())opener.postMessage({type:"wg3:ready",nonce:nonce()},peer)};
            addEventListener("load",ready);setInterval(ready,250);
          </script>`}));
        const resourceIds = ["saudi-sources", "contract-deadline", "tam-pdf", "licensed-lawyer", "wg3-handoff"];
        for (const path of ["/assistant", "/projects"]) {
            await page.goto(origin + path);
            if (path === "/assistant") {
                const summary = page.locator("dl[aria-label='الاشتراك']");
                await summary.waitFor();
                const usage = await (await page.request.get(origin + "/api/user/profile")).json();
                assert.equal(await summary.locator("time").getAttribute("datetime"), usage.creditsResetDate);
                assert.equal(await summary.locator("dd").nth(1).innerText(), usage.creditsRemaining + " من " + usage.monthlyAiLimit);
                await page.getByRole("button", { name: "English", exact: true }).tap();
                const en = page.locator("dl[aria-label='Subscription']");
                assert.equal(await en.locator("a").innerText(), usage.tier);
                assert.equal(await en.locator("a").getAttribute("href"), "/en/subscription");
                await page.getByRole("button", { name: "العربية", exact: true }).tap();
            }
            const nav = page.getByRole("navigation", {name: "أدوات مساحة العمل"});
            await nav.waitFor();
            assert.deepEqual(await nav.getByRole("link").evaluateAll(items => items.map(a => a.hash.slice(1))), resourceIds);
            assert.ok(await nav.locator("img").evaluateAll(items => items.length === 3 && items.every(i => i.complete && i.naturalWidth > 0)));
            const id = path === "/assistant" ? "contract-deadline" : "saudi-sources";
            await nav.locator('a[href$="#' + id + '"]').tap();
            await page.waitForURL(origin + "/legal-resources#" + id);
            await page.waitForFunction(id => {
                const rect = document.getElementById(id)?.getBoundingClientRect();
                return rect && rect.top >= 0 && rect.bottom <= innerHeight;
            }, id);
            if (id === "contract-deadline") {
                await page.locator("#deadline").fill("2028-06-12");
                await page.locator("#lead").selectOption("3");
                const download = page.waitForEvent("download");
                await page.getByRole("button", { name: "تنزيل ملف التقويم" }).tap();
                assert.equal((await download).suggestedFilename(), "agd-contract-deadline.ics");
            } else {
                await page.locator("#law-search").fill("الإثبات");
                await page.getByRole("link", {name: "نظام الإثبات", exact:true}).waitFor();
            }
        }
        const hydrated=page.waitForResponse(r=>r.url()===origin+"/api/billing/trial");
        await page.goto(origin+"/legal-resources");
        await hydrated;
        await assertArabicFont(page, "#tam-pdf");

        const resourcesTools=page.getByRole("region",{name:"أدوات تام PDF للعقود"}).getByRole("link");
        assert.deepEqual(await resourcesTools.evaluateAll(links=>links.map(link=>link.href)),toolPaths);
        const popupReady=page.waitForEvent("popup",{timeout:15000});
        await page.locator("#wg3-pdf").setInputFiles({name:"synthetic.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.4 test fixture")});
        await page.getByRole("button",{name:"نقل الملف إلى وقّع"}).click();
        const popup=await popupReady;
        try { await page.getByRole("status").filter({hasText:"استلم وقّع الملف"}).waitFor({timeout:22000}); }
        catch {
            const message=await page.locator("section[aria-labelledby=wg3-handoff] [role=status]").textContent({timeout:2000}).catch(()=>"No handoff status");
            const popupState=await popup.evaluate(()=>({hasOpener:Boolean(opener),hasNonce:location.hash.startsWith("#agd-import="),origin:location.origin})).catch(()=>({closed:true}));
            throw Error("WG3 handoff check: "+message+" "+JSON.stringify(popupState));
        }
        console.log("WG3 handoff verified with an isolated recipient fixture.");
        await page.goto(origin+"/projects/"+projectId);
        const projectTools=page.locator("details").filter({has:page.getByText("أدوات تام PDF للعقود",{exact:true})});
        await projectTools.locator("summary").click();
        const links=projectTools.getByRole("link");
        assert.deepEqual(await links.evaluateAll(items=>items.map(link=>link.href)),toolPaths);
        let toolRequest;
        await context.route("https://pdf.wasfai.com/**",route=>{
            toolRequest=route.request();
            return route.fulfill({contentType:"text/html",body:"<title>Tam PDF fixture</title>"});
        });
        const opened=page.waitForEvent("popup");
        await links.first().click();
        const toolPage=await opened;
        await toolPage.waitForLoadState();
        assert.equal(toolPage.url(),toolPaths[0]);
        assert.equal(toolRequest.headers().referer,undefined);
        assert.equal(await toolPage.evaluate(()=>window.opener===null),true);
        await toolPage.close();
        console.log("Tam PDF tools verified from Legal Resources and the project documents tab.");
        const chatRequests=[];
        await page.route(origin+"/api/chat", async route => {
            if (route.request().method() !== "POST") return route.continue();
            chatRequests.push(route.request().postDataJSON());
            // Close the response after a partial delta, as an interrupted connection can.
            await route.fulfill({contentType:"text/event-stream",body:'data: {"type":"content_delta","text":"Partial browser fixture."}\n\n'});
        });
        await page.goto(origin+"/assistant/chat/"+chatId);
        await page.getByText("Synthetic streaming answer.",{exact:true}).first().waitFor();
        const prompt=page.getByRole("textbox",{name:"كيف يمكنني مساعدتك في عقدك؟"});
        await prompt.fill("Check interruption handling");
        await prompt.press("Enter");
        await page.getByText("توقّف الرد قبل اكتماله.",{exact:false}).waitFor();
        await page.getByText("Partial browser fixture.",{exact:true}).first().waitFor();
        await prompt.fill("Continue the partial response");
        const followup=page.waitForResponse(response=>response.request().method()==="POST" && response.url()===origin+"/api/chat");
        await prompt.press("Enter");
        await followup;
        assert.equal(chatRequests[1].messages.at(-2).content,"Partial browser fixture.");
        console.log("Chromium verified Arabic layout, tracked-change guards with a simulated Word host, and confirmed Google Picker import using simulated Google services.");
    } finally {await browser.close();}
}

export async function exerciseProjectWorkflowUI(origin, cookies, projectId) {
    const browser = await launchBrowser();
    try {
        const context = await browser.newContext({viewport:{width:360,height:780},hasTouch:true,isMobile:true});
        await restoreCookies(context, cookies, origin);
        const page = await context.newPage();
        await page.goto(origin + "/workflows");
        await page.evaluate(() => localStorage.setItem("mike.selectedModel", "ollama-local"));
        await page.goto(origin + "/workflows");
        await page.getByRole("button", { name: "Generate CP Checklist", exact: true }).first().click();
        await page.getByRole("button", { name: "Use", exact: true }).click();
        await page.locator("summary").filter({hasText: "PDF tools"}).click();
        for (const path of toolPaths) assert.equal(await page.locator('details[open] a[href="' + path + '"]').count(), 1);
        await page.locator("summary").filter({hasText: "PDF tools"}).tap();
        await page.getByRole("switch", {name:"Create in a project"}).tap();
        await page.getByPlaceholder("Select a project…").tap();
        await page.getByRole("button", {name:"Synthetic project",exact:true}).tap();
        const launch = page.waitForRequest(req => req.method() === "POST" && req.url() === origin + "/api/projects/" + projectId + "/chat");
        await page.getByRole("button", {name:"Start Chat",exact:true}).tap();
        const launched = (await launch).postDataJSON();
        assert.equal(launched.model,"ollama-local");
        assert.equal(launched.messages[0].workflow.id,"builtin-cp-checklist");
        assert.ok(new URL(page.url()).pathname.startsWith("/projects/" + projectId + "/assistant/chat/"));
        await page.getByText("Synthetic streaming answer.",{exact:true}).first().waitFor();
        await page.reload();
        await page.getByText("Synthetic streaming answer.",{exact:true}).first().waitFor();
        console.log("Touch-driven project workflow selected its model, streamed and reloaded the saved response.");
    } finally {
        await browser.close();
    }
}
