"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function HomeNavigation({ items, targets, locale }: { items: string[]; targets: string[]; locale: "ar" | "en" }) {
    const [open, setOpen] = useState(false);
    const nav = useRef<HTMLElement>(null);
    const toggle = useRef<HTMLButtonElement>(null);
    const label = locale === "ar" ? "القائمة" : "Menu";
    useEffect(() => {
        if (!open) return;
        function dismiss(event: PointerEvent) {
            if (!nav.current?.contains(event.target as Node)) setOpen(false);
        }
        function escape(event: KeyboardEvent) {
            if (event.key === "Escape") {
                setOpen(false);
                toggle.current?.focus();
            }
        }
        document.addEventListener("pointerdown", dismiss);
        document.addEventListener("keydown", escape);
        return () => {
            document.removeEventListener("pointerdown", dismiss);
            document.removeEventListener("keydown", escape);
        };
    }, [open]);
    return <nav ref={nav} className="home-nav" aria-label={label}>
        <button ref={toggle} type="button" className="nav-toggle action-outline" aria-expanded={open}
            aria-controls="home-links" onClick={() => setOpen(!open)}>
            {open ? <X size={20} /> : <Menu size={20} />}<span>{label}</span>
        </button>
        <div id="home-links" className="home-links" data-open={open}>
            {items.map((label, i) => <a key={targets[i]} href={targets[i]} onClick={() => setOpen(false)}>{label}</a>)}
            <a className="mobile-login" href={locale === "ar" ? "/login" : "/en/login"}>{locale === "ar" ? "تسجيل الدخول" : "Log in"}</a>
        </div>
    </nav>;
}
