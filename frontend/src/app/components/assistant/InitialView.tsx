"use client";

import { useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useUserProfile } from "@/contexts/UserProfileContext";
import { BizLawIcon } from "@/components/chat/mike-icon";
import { ChatInput, type ChatInputHandle } from "./ChatInput";
import { SelectAssistantProjectModal } from "./SelectAssistantProjectModal";
import { LEGAL_QUICK_ACTIONS } from "@/lib/legalQuickActions";
import type { MikeMessage } from "../shared/types";

interface InitialViewProps {
    onSubmit: (message: MikeMessage) => void;
}

export function InitialView({ onSubmit }: InitialViewProps) {
    const { user } = useAuth();
    const { profile } = useUserProfile();
    const [projectModalOpen, setProjectModalOpen] = useState(false);
    const input = useRef<ChatInputHandle>(null);
    const username = profile?.displayName?.trim() || user?.email?.split("@")[0] || "";
    return (
        <div className="flex h-full min-h-0 w-full flex-col overflow-y-auto px-3 sm:px-6">
            <div className="mx-auto my-auto w-full max-w-4xl py-6">
                <header className="mb-5 flex items-center justify-center gap-3" dir="rtl">
                    <BizLawIcon size={35} />
                    <h1 className="min-w-0 break-words text-xl font-semibold sm:text-3xl">مرحباً {username}</h1>
                </header>
                <p className="mb-3 text-center text-sm text-gray-500">اختر أداة قانونية أو اكتب طلبك مباشرة</p>
                <section aria-label="Legal tools" className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {LEGAL_QUICK_ACTIONS.map((action) => (
                        <button key={action.id} type="button"
                            onClick={() => input.current?.setPrompt("أجب بالعربية ما لم أطلب غير ذلك.\n" + action.prompt)}
                            className="min-h-16 rounded-xl border border-gray-200 bg-white p-3 text-start text-gray-900 shadow-sm transition hover:border-amber-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-600">
                            <span dir="rtl" className="block text-sm font-semibold">{action.ar}</span>
                            <span className="block text-xs text-gray-500">{action.en}</span>
                        </button>
                    ))}
                </section>
                <ChatInput ref={input} onSubmit={onSubmit} onCancel={() => {}}
                    isLoading={false} onProjectsClick={() => setProjectModalOpen(true)} />
                <p className="mt-3 text-center text-xs leading-6 text-gray-500" dir="rtl">
                    قد يخطئ الذكاء الاصطناعي. راجع النتائج والمراجع مع مختص قانوني.
                    لا ترفع مستندات سرية أو بيانات حساسة في النسخة التجريبية.
                </p>
            </div>
            <SelectAssistantProjectModal open={projectModalOpen} onClose={() => setProjectModalOpen(false)} />
        </div>
    );
}
