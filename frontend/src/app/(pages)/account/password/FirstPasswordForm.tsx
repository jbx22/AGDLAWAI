"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";

export function FirstPasswordForm({ recent, email }: { recent: boolean; email: string }) {
  const router = useRouter();
  const [verify, setVerify] = useState(!recent);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const button = "min-h-12 rounded-lg bg-[#164842] px-4 text-white disabled:opacity-50";
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    if (data.get("password") !== data.get("confirm")) {
      setMessage("كلمتا المرور غير متطابقتين."); return;
    }
    setMessage(""); setBusy(true);
    try {
      const response = await fetch("/api/user/first-password", { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: data.get("password") }) });
      if (response.ok || response.status === 409) { form.reset(); router.refresh(); }
      else if (response.status === 401) { form.reset(); setVerify(true); }
      else setMessage("تعذر حفظ كلمة المرور. حاول مرة أخرى.");
    } catch { setMessage("تحقق من الاتصال وحاول مرة أخرى."); }
    finally { setBusy(false); }
  }
  async function confirmGoogle() {
    setBusy(true); setMessage("");
    try { await signIn("google", { redirectTo: "/account/password" }, { login_hint: email, prompt: "select_account" }); }
    catch { setBusy(false); setMessage("تعذر فتح Google. حاول مرة أخرى."); }
  }
  return <>
    <p className="text-sm">أضف كلمة مرور لتتمكن من فتح مساحة العمل نفسها بالبريد الإلكتروني أو عبر Google.</p>
    {verify
      ? <button type="button" className={button} disabled={busy} onClick={confirmGoogle}>تأكيد الحساب عبر Google</button>
      : <form onSubmit={save} className="grid max-w-md gap-3">
        <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
        <label>كلمة المرور الجديدة (10 أحرف على الأقل)
          <input id="first-password" name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128}
            className="mt-1 min-h-12 w-full rounded-lg border px-3" /></label>
        <label>تأكيد كلمة المرور
          <input id="confirm-password" name="confirm" type="password" autoComplete="new-password" required minLength={10} maxLength={128}
            className="mt-1 min-h-12 w-full rounded-lg border px-3" /></label>
        <button type="submit" className={button} disabled={busy}>حفظ كلمة المرور</button>
      </form>}
    {message && <p role="alert" className="text-sm text-red-800">{message}</p>}
  </>;
}
