"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

type Props = { locale?: "ar" | "en"; compact?: boolean; className?: string };

export function LogoutButton({ locale, compact = false, className = "" }: Props) {
    const { signOut } = useAuth();
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const label = locale === "en" ? "Log out" : locale === "ar" ? "تسجيل الخروج" : "تسجيل الخروج / Log out";

    async function logout() {
        setBusy(true);
        setFailed(false);
        try {
            await signOut(locale);
        } catch {
            setFailed(true);
            setBusy(false);
        }
    }

    return <div>
        <button type="button" onClick={logout} disabled={busy} aria-busy={busy} aria-label={label} title={label}
            className={`inline-flex min-h-11 min-w-11 items-center gap-2 rounded-md px-3 text-sm font-medium hover:bg-secondary focus-visible:outline-2 disabled:opacity-60 ${className}`}>
            <LogOut size={17} aria-hidden="true" />
            {!compact && <span>{label}</span>}
        </button>
        {failed && <p role="alert" className="px-2 text-sm">{locale === "en" ? "Couldn’t log out. Please try again." : "تعذّر تسجيل الخروج. حاول مرة أخرى."}</p>}
    </div>;
}
