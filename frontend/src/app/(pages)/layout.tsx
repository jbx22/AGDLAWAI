"use client";

import { useState, useEffect, useRef } from "react";
import { PanelLeft } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { ChatHistoryProvider } from "@/app/contexts/ChatHistoryContext";
import { SidebarContext } from "@/app/contexts/SidebarContext";
import { AppSidebar } from "@/app/components/shared/AppSidebar";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function BizLawLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const { isAuthenticated, authLoading } = useAuth();
    const pathname = usePathname();

    const [desktop, setDesktop] = useState(false);
    const [desktopOpen, setDesktopOpen] = useState(true);
    const [mobileOpen, setMobileOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    const sidebar = useRef<HTMLDivElement>(null);
    const isSidebarOpen = desktop ? desktopOpen : mobileOpen;
    useEffect(() => {
        const media = window.matchMedia("(min-width: 768px)");
        const sync = () => { setDesktop(media.matches); setMobileOpen(false); };
        setDesktopOpen(localStorage.getItem("sidebarOpen") !== "false");
        sync();
        media.addEventListener("change", sync);
        return () => media.removeEventListener("change", sync);
    }, []);
    useEffect(() => { setMobileOpen(false); }, [pathname]);
    useEffect(() => {
        if (!mobileOpen) return;
        sidebar.current?.querySelector<HTMLButtonElement>("button")?.focus();
        const dismiss = (event: KeyboardEvent) => {
            if (event.key === "Escape") { setMobileOpen(false); trigger.current?.focus(); }
        };
        document.addEventListener("keydown", dismiss);
        return () => document.removeEventListener("keydown", dismiss);
    }, [mobileOpen]);
    const setOpen = (open: boolean) => {
        if (desktop) {
            setDesktopOpen(open);
            localStorage.setItem("sidebarOpen", String(open));
        } else {
            setMobileOpen(open);
            if (!open) trigger.current?.focus();
        }
    };
    const handleSidebarToggle = () => setOpen(!isSidebarOpen);

    if (!isAuthenticated && pathname === "/legal-resources") {
        return (
            <div className="min-h-dvh bg-[#f7f5ef]">
                <header className="border-b bg-white px-4 py-3">
                    <Link href="/" className="inline-flex min-h-11 items-center font-bold text-[#151827]">
                        AGD LAW AI
                    </Link>
                </header>
                <main>{children}</main>
            </div>
        );
    }

    if (authLoading) {
        return (
            <div className="flex h-screen items-center justify-center">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-300 border-t-gray-700" />
            </div>
        );
    }

    if (!isAuthenticated) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[#f7f5ef]">
                <div className="text-center max-w-md px-6">
                    <h1 className="text-2xl font-bold text-[#151827] mb-4">الرجاء تسجيل الدخول</h1>
                    <p className="text-[#55565c] mb-6">يجب تسجيل الدخول للوصول إلى هذه الصفحة.</p>
                    <Link href="/login" className="inline-flex items-center gap-2 rounded-md bg-[#c9a84c] px-5 py-3 text-sm font-bold text-[#151827] transition hover:bg-[#d9ba65]">
                        تسجيل الدخول
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <ChatHistoryProvider>
            <SidebarContext.Provider
                value={{ setSidebarOpen: setOpen }}
            >
                <div className="h-dvh bg-background flex flex-col">
                    <div className="flex-1 flex overflow-hidden">
                        {mobileOpen && <button type="button" tabIndex={-1} aria-label="Close navigation"
                            onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-[#163c33]/30 md:hidden" />}
                        <div ref={sidebar} id="workspace-sidebar" className="shrink-0">
                        <AppSidebar
                            isOpen={isSidebarOpen}
                            onToggle={handleSidebarToggle}
                        />
                        </div>
                        <div inert={mobileOpen || undefined} className="min-w-0 flex-1 flex flex-col h-dvh md:overflow-hidden relative w-full">
                            {/* Mobile header */}
                            <div className="flex md:hidden items-center gap-3 border-b bg-[#e9f1e5] px-3 py-1.5 shrink-0">
                                <button
                                    ref={trigger}
                                    aria-expanded={mobileOpen}
                                    aria-controls="workspace-sidebar"
                                    onClick={handleSidebarToggle}
                                    className="flex h-11 w-11 items-center justify-center rounded-full bg-white/70 text-gray-700 shadow-[0_8px_24px_rgba(15,23,42,0.12)] ring-1 ring-white/70 backdrop-blur-md transition-all hover:bg-white/90 active:scale-95"
                                    title="Open sidebar"
                                    aria-label="Open sidebar"
                                >
                                    <PanelLeft className="h-4 w-4" />
                                </button>
                                <span className="text-sm font-bold text-primary" dir="ltr">AGD LAW AI</span>
                            </div>
                            <main className="flex-1 overflow-y-auto md:overflow-hidden w-full h-full">
                                {children}
                            </main>
                        </div>
                    </div>
                </div>
            </SidebarContext.Provider>
        </ChatHistoryProvider>
    );
}
