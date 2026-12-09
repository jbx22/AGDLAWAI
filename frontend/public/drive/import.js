"use strict";
const el = id => document.getElementById(id);
const project = new URLSearchParams(location.search).get("project");
const mime = { pdf:"application/pdf", docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document", doc:"application/msword", gdoc:"application/vnd.google-apps.document" };
const maxBytes = 10 * 1024 * 1024;
let choice, token, config, client;
function loadScript(src) {
    return new Promise((resolve,reject) => {
        const script = document.createElement("script");
        script.src = src; script.onload = resolve; script.onerror = reject; document.head.append(script);
    });
}
function clearChoice() {
    choice = null; token = null; el("import").disabled = true; el("name").textContent = "";
}
async function prepare() {
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(project || "")) throw Error("افتح الاستيراد من صفحة المشروع.");
    el("back").href = "/projects/" + project;
    const response = await fetch("/api/integrations/drive",{cache:"no-store"});
    if (!response.ok) throw Error("سجّل دخولك ثم افتح المشروع مجدداً.");
    config = await response.json();
    if (!config.configured) throw Error("لم تُضبط بيانات تطبيق Google Drive لهذا الموقع بعد.");
    await Promise.all([loadScript("https://accounts.google.com/gsi/client"),loadScript("https://apis.google.com/js/api.js")]);
    await new Promise((resolve,reject) => gapi.load("picker",{callback:resolve,onerror:reject,timeout:15000,ontimeout:reject}));
    client = google.accounts.oauth2.initTokenClient({
        client_id:config.clientId, scope:"https://www.googleapis.com/auth/drive.file", include_granted_scopes:false,
        error_callback:() => { el("choose").disabled = false; el("status").textContent = "تعذر فتح نافذة التفويض."; },
        callback:result => {
            el("choose").disabled = false;
            if (result.error || !result.access_token) { el("status").textContent = "لم يكتمل تفويض Google."; return; }
            token = result.access_token;
            const view = new google.picker.DocsView().setMimeTypes(Object.values(mime).join(","));
            new google.picker.PickerBuilder().addView(view).setOAuthToken(token).setDeveloperKey(config.developerKey)
                .setAppId(config.appId).setOrigin(location.origin).setCallback(event => {
                    if (event.action === google.picker.Action.CANCEL) { clearChoice(); return; }
                    if (event.action !== google.picker.Action.PICKED) return;
                    const file = event.docs?.[0];
                    if (!file || !/^[\w-]+$/.test(file.id) || !Object.values(mime).includes(file.mimeType)) { clearChoice(); return; }
                    choice = file; el("name").textContent = file.name; el("import").disabled = false;
                }).build().setVisible(true);
        }
    });
    el("choose").disabled = false;
}
el("choose").onclick = () => { clearChoice(); el("status").textContent = ""; el("choose").disabled = true; client.requestAccessToken(); };
el("import").onclick = async () => {
    if (!choice || !token || el("import").disabled) return;
    el("choose").disabled = el("import").disabled = true;
    const file = choice;
    try {
        const native = file.mimeType === mime.gdoc;
        const suffix = native ? "/export?mimeType=" + encodeURIComponent(mime.docx) : "?alt=media";
        const headers = { Authorization:"Bearer " + token };
        if (file.resourceKey && /^[\w-]+$/.test(file.resourceKey)) headers["X-Goog-Drive-Resource-Keys"] = file.id + "/" + file.resourceKey;
        const r = await fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(file.id) + suffix,
            {headers,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"});
        if (!r.ok || !r.body) throw Error("تعذر تنزيل الملف. أعد اختيار الملف من Google Drive.");
        const reader = r.body.getReader();
        const chunks = []; let size = 0;
        while (true) {
            const {done,value} = await reader.read(); if (done) break;
            size += value.length;
            if (size > maxBytes) { await reader.cancel(); throw Error("حجم الملف أكبر من الحد المسموح."); }
            chunks.push(value);
        }
        const ext = native ? "docx" : Object.keys(mime).find(key => mime[key] === file.mimeType);
        const name = file.name.toLowerCase().endsWith("." + ext) ? file.name : file.name + "." + ext;
        const form = new FormData(); form.append("file",new File(chunks,name,{type:native ? mime.docx : file.mimeType}));
        const uploaded = await fetch("/api/projects/" + project + "/documents",{method:"POST",body:form});
        if (!uploaded.ok) throw Error("تعذر تأكيد الاستيراد. راجع مستندات المشروع قبل إعادة المحاولة.");
        el("status").textContent = "حُفظ الملف في المشروع.";
    } catch (err) { el("status").textContent = err.message || "تعذر الاستيراد."; }
    finally { clearChoice(); el("choose").disabled = false; }
};
prepare().catch(err => { el("status").textContent = err.message || "تعذر تحميل Google Drive."; });
