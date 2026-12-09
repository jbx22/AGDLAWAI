import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {Document, Packer, Paragraph} from "docx";
export async function exerciseUI(origin,cookies,projectId) {
    const require=createRequire(process.env.AGD_UI_RUNNER+"/package.json");
    const {chromium}=require("playwright-core");
    const browser=await chromium.launch({channel:"chrome",headless:true});
    try {
        const context=await browser.newContext({viewport:{width:360,height:780},hasTouch:true,isMobile:true});
        await context.addCookies([...cookies.values()].map(pair=>{
            const i=pair.indexOf("=");return {url:origin,name:pair.slice(0,i),value:pair.slice(i+1)};
        }));
        const page=await context.newPage();
        const errors=[];
        page.on("pageerror",err=>errors.push(err.message));
        await page.route("https://appsforoffice.microsoft.com/**",route=>route.fulfill({contentType:"text/javascript",body:`
            window.officeFixture={selection:"Synthetic selected clause",mode:"Off",applied:null};
            window.Office={HostType:{Word:"Word"},AsyncResultStatus:{Succeeded:"ok"},CoercionType:{Text:"text"},onReady:cb=>cb({host:"Word"}),
                context:{requirements:{isSetSupported:()=>true},document:{getSelectedDataAsync:(_,cb)=>cb({status:"ok",value:officeFixture.selection})}}};
            window.Word={ChangeTrackingMode:{off:"Off",trackAll:"TrackAll",trackMineOnly:"TrackMineOnly"},InsertLocation:{replace:"Replace"},
                run:async cb=>cb({sync:async()=>{},document:{load(){},get changeTrackingMode(){return officeFixture.mode},
                getSelection(){return {text:officeFixture.selection,load(){},insertText(text){officeFixture.applied=text}}}}})};`}));
        await page.goto(origin+"/word/taskpane.html");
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
        await page.evaluate(()=>{officeFixture.mode="TrackAll";officeFixture.selection="Changed selection";});
        await page.locator("#apply").click();
        await page.waitForFunction(()=>document.getElementById("status").textContent.includes("تغيّر"));
        await page.evaluate(()=>{officeFixture.selection="Synthetic selected clause";});
        await page.locator("#apply").click();
        await page.waitForFunction(()=>officeFixture.applied==="Synthetic proposed clause.");
        const file=await Packer.toBuffer(new Document({sections:[{children:[new Paragraph("Synthetic contract fixture")]}]}));
        let scope, tokenForwarded=false;
        page.on("request",request=>{ if(request.url().startsWith(origin) && request.headers().authorization==="Bearer fixture-drive-token") tokenForwarded=true; });
        await page.route("https://accounts.google.com/gsi/client",route=>route.fulfill({contentType:"text/javascript",body:`
            window.google??={};google.accounts={oauth2:{initTokenClient(opts){window.driveScope=opts.scope;return {requestAccessToken(){opts.callback({access_token:"fixture-drive-token"})}}}}};`}));
        await page.route("https://apis.google.com/js/api.js",route=>route.fulfill({contentType:"text/javascript",body:`
            window.gapi={load:(name,opts)=>opts.callback()};window.google??={};google.picker={
              DocsView:class {setMimeTypes(){return this}},Action:{CANCEL:"cancel",PICKED:"picked"},
              PickerBuilder:class {addView(){return this}setOAuthToken(){return this}setDeveloperKey(){return this}setAppId(){return this}setOrigin(){return this}
              setCallback(cb){this.cb=cb;return this}build(){return this}setVisible(){this.cb({action:"picked",docs:[{id:"fixture",name:"Fixture",mimeType:"application/vnd.google-apps.document"}]})}}
            };`}));
        await page.route("https://www.googleapis.com/drive/v3/files/fixture/**",route=>route.fulfill({status:200,contentType:"application/octet-stream",body:file}));
        await page.goto(origin+"/drive/import.html?project="+projectId);
        await page.locator("#choose").click();
        scope=await page.evaluate(()=>window.driveScope);
        assert.equal(scope,"https://www.googleapis.com/auth/drive.file");
        assert.equal(await page.locator("#name").textContent(),"Fixture");
        await page.locator("#import").click();
        await page.waitForFunction(()=>document.getElementById("status").textContent.includes("حُفظ"));
        assert.equal(tokenForwarded,false);
        assert.deepEqual(errors,[]);
        await context.route("https://wg3.wasfai.com/**",route=>route.fulfill({contentType:"text/html",body:`
          <script>
            const nonce=()=>location.hash.slice("#agd-import=".length);
            const peer="http://127.0.0.1:3411";
            addEventListener("message",event=>{
              if(event.origin!==peer||event.source!==opener||event.data.nonce!==nonce()||event.data.type!=="agd:pdf")return;
              if(new TextDecoder().decode(event.data.file).startsWith("%PDF-")) opener.postMessage({type:"wg3:received",nonce:nonce()},peer);
            });
            const ready=()=>{if(opener&&nonce())opener.postMessage({type:"wg3:ready",nonce:nonce()},peer)};
            addEventListener("load",ready);setInterval(ready,250);
          </script>`}));
        const hydrated=page.waitForResponse(r=>r.url()===origin+"/api/billing/trial");
        await page.goto(origin+"/legal-resources");
        await hydrated;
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
        console.log("Chromium verified Arabic layout, tracked-change guards with a simulated Word host, and confirmed Google Picker import using simulated Google services.");
    } finally {await browser.close();}
}
