"use strict";
const el = id => document.getElementById(id);
let authenticated = false, wordReady = false, original = "", generation = 0, busy = false;
function refresh() {
    const allowed = el("confirm").checked && Boolean(el("excerpt").value.trim());
    el("copy").disabled = !allowed;
    el("generate").disabled = busy || !authenticated || !allowed || !el("instruction").value.trim() ||
        (el("provider").value === "openrouter" && !el("model").value.trim());
    el("apply").disabled = busy || !wordReady || !original || el("result").hidden || !el("suggestion").value.trim();
    el("model-label").hidden = el("provider").value !== "openrouter";
}
function invalidate() {
    generation++;
    el("confirm").checked = false;
    el("result").hidden = true;
    el("suggestion").value = "";
    refresh();
}
for (const name of ["excerpt","instruction","model","provider"]) el(name).addEventListener("input", invalidate);
el("confirm").addEventListener("change", () => {
    if (!el("confirm").checked) invalidate();
    refresh();
});
el("suggestion").addEventListener("input", refresh);
el("clear").onclick = () => {
    original = ""; el("excerpt").value = ""; invalidate(); el("status").textContent = "تم المسح.";
};
el("copy").onclick = async () => {
    try { await navigator.clipboard.writeText(el("excerpt").value); el("status").textContent = "تم النسخ."; }
    catch { el("excerpt").focus(); el("excerpt").select(); el("status").textContent = "انسخ النص المحدد يدوياً."; }
};
async function checkAccount() {
    try {
        const r = await fetch("/api/clause-review", { cache:"no-store" });
        authenticated = r.ok;
        if (r.ok) {
            const config = await r.json();
            for (const option of el("provider").options) {
                if (option.value !== "included") option.disabled = !config[option.value];
            }
        }
    } catch { authenticated = false; }
    el("login").hidden = authenticated; refresh();
}
void checkAccount();
el("generate").onclick = async () => {
    if (el("generate").disabled) return;
    const sequence = ++generation;
    busy = true; el("result").hidden = true; refresh(); el("status").textContent = "جارٍ إعداد الصياغة…";
    try {
        const response = await fetch("/api/clause-review", { method:"POST", headers:{"Content-Type":"application/json"},
            body:JSON.stringify({excerpt:el("excerpt").value, instruction:el("instruction").value, model:el("model").value,
                provider:el("provider").value, consent:el("confirm").checked}) });
        if (sequence !== generation) return;
        if (!response.ok) {
            if (response.status === 401) void checkAccount();
            throw Error(response.status === 402 ? "تحقق من حصة الحساب ومفتاح المزود." : "تعذر إعداد الاقتراح. تحقق من الاتصال والحساب.");
        }
        const { suggestion } = await response.json();
        if (sequence !== generation) return;
        el("suggestion").value = suggestion; el("result").hidden = false;
        el("status").textContent = "الاقتراح جاهز للمراجعة.";
    } catch (err) { if (sequence === generation) el("status").textContent = err.message; }
    finally { busy = false; refresh(); }
};
if (typeof Office !== "undefined") Office.onReady(info => {
    if (info.host !== Office.HostType.Word) return;
    wordReady = Office.context.requirements.isSetSupported("WordApi","1.4");
    el("read").disabled = false;
    el("read").onclick = () => Office.context.document.getSelectedDataAsync(Office.CoercionType.Text, result => {
        original = ""; el("excerpt").value = ""; invalidate();
        const text = result.status === Office.AsyncResultStatus.Succeeded ? String(result.value || "") : "";
        if (!text.trim() || text.length > 16000) { el("status").textContent = "حدد بنداً بين حرف واحد و16000 حرف."; return; }
        el("excerpt").value = original = text; el("status").textContent = "راجع المقتطف قبل إرساله.";
    });
    refresh();
});
el("apply").onclick = async () => {
    if (el("apply").disabled) return;
    const source = original, replacement = el("suggestion").value, sequence = generation;
    busy = true; refresh();
    try {
        await Word.run(async context => {
            const doc = context.document;
            const range = doc.getSelection();
            range.load("text"); doc.load("changeTrackingMode"); await context.sync();
            if (sequence !== generation || range.text !== source) throw Error("تغيّر التحديد. اقرأ البند مرة أخرى.");
            if (![Word.ChangeTrackingMode.trackAll, Word.ChangeTrackingMode.trackMineOnly].includes(doc.changeTrackingMode)) throw Error("فعّل تعقّب التغييرات في Word قبل التطبيق.");
            range.insertText(replacement, Word.InsertLocation.replace); await context.sync();
        });
        original = ""; invalidate(); el("status").textContent = "أُدرج التعديل. يمكنك قبوله أو رفضه داخل Word.";
    } catch (err) { el("status").textContent = err.message || "تعذر إدراج التعديل."; }
    finally { busy = false; refresh(); }
};
