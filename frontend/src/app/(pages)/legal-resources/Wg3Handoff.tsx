"use client";

import { useEffect, useRef, useState } from "react";

const wg3Origin = "https://wg3.wasfai.com";
const maxPdfBytes = 12 * 1024 * 1024;

export function Wg3Handoff() {
  const fileInput = useRef<HTMLInputElement>(null);
  const cleanup = useRef<(() => void) | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => () => cleanup.current?.(), []);

  function sendPdf() {
    const file = fileInput.current?.files?.[0];
    if (!file || !/\.pdf$/i.test(file.name) || !file.size || file.size > maxPdfBytes) {
      setMessage("اختر ملف PDF صالحاً لا يتجاوز 12 ميغابايت.");
      return;
    }

    const selectedFile = file;
    const nonce = crypto.randomUUID();
    const popup = window.open(wg3Origin + "/#agd-import=" + nonce, "_blank");
    if (!popup) {
      setMessage("اسمح بفتح نافذة وقّع أو افتحها من الرابط وارفع الملف مباشرة.");
      return;
    }

    setBusy(true);
    setMessage("جارٍ فتح وقّع لإرسال الملف الذي اخترته.");
    let transferStarted = false;
    function finish(status: string) {
      cleanup.current?.();
      cleanup.current = null;
      setBusy(false);
      setMessage(status);
    }

    async function receive(event: MessageEvent) {
      if (event.origin !== wg3Origin || event.source !== popup || event.data?.nonce !== nonce) return;

      if (event.data.type === "wg3:received" && transferStarted) {
        finish("استلم وقّع الملف. أكّد حفظه كمسودة في نافذة وقّع.");
      }

      if (event.data.type === "wg3:ready" && !transferStarted) {
        transferStarted = true;
        try {
          const buffer = await selectedFile.arrayBuffer();
          if (new TextDecoder().decode(buffer.slice(0, 5)) !== "%PDF-") {
            finish("تعذر قراءة ملف PDF. اختر نسخة PDF صالحة.");
            return;
          }
          if (!cleanup.current) return;
          popup?.postMessage({ type: "agd:pdf", nonce, name: selectedFile.name, file: buffer }, wg3Origin, [buffer]);
        } catch {
          finish("تعذر نقل الملف. جرّب فتح وقّع ورفعه مباشرة.");
        }
      }
    }

    const timer = window.setTimeout(() => finish("تعذر تأكيد استلام الملف. افتح وقّع وارفعه مباشرة."), 20_000);
    window.addEventListener("message", receive);
    cleanup.current = () => {
      window.clearTimeout(timer);
      window.removeEventListener("message", receive);
    };
  }

  return (
    <section className="rounded-xl border bg-white p-5" aria-labelledby="wg3-handoff">
      <h2 id="wg3-handoff" className="text-lg font-bold">التوقيع الإلكتروني عبر وقّع</h2>
      <p className="mt-2 text-sm text-gray-600">
        اختر النسخة النهائية من العقد لنقلها إلى وقّع. بعد تسجيل الدخول في وقّع، يمكنك حفظها كمسودة ومراجعتها قبل إرسال طلب التوقيع.
      </p>
      <label className="mt-4 block text-sm font-medium" htmlFor="wg3-pdf">ملف العقد النهائي (PDF، حتى 12 ميغابايت)</label>
      <input ref={fileInput} id="wg3-pdf" type="file" accept=".pdf,application/pdf" disabled={busy} className="mt-2 block w-full rounded-lg border p-3 text-sm" />
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" disabled={busy} onClick={sendPdf} className="min-h-12 rounded-lg bg-[#1a1a2e] px-4 text-white disabled:opacity-50">نقل الملف إلى وقّع</button>
        <a href={wg3Origin} rel="noreferrer" className="inline-flex min-h-12 items-center rounded-lg border px-4">فتح وقّع</a>
      </div>
      {message && <p role="status" className="mt-3 text-sm">{message}</p>}
    </section>
  );
}
