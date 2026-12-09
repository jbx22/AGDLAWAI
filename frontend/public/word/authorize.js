"use strict";
const challenge = new URLSearchParams(location.search).get("challenge");
const approve = document.getElementById("approve");
const statusText = document.getElementById("status");
if (typeof Office !== "undefined" && /^[A-Za-z0-9_-]{43}$/.test(challenge || "")) Office.onReady(() => { approve.disabled = false; });
approve.onclick = async () => {
    approve.disabled = true;
    try {
        const r = await fetch("/api/word/session",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"authorize",challenge})});
        if (r.status === 401) {
            location.assign("/login?callbackUrl="+encodeURIComponent(location.pathname+location.search)); return;
        }
        if (!r.ok) throw Error();
        const {code} = await r.json();
        Office.context.ui.messageParent(JSON.stringify({challenge,code}),{targetOrigin:location.origin});
        statusText.textContent = "تم التفويض. عد إلى Word.";
    } catch { statusText.textContent = "تعذر تفويض Word."; approve.disabled = false; }
};
