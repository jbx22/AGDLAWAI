"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAssistantChat } from "@/app/hooks/useAssistantChat";
import { useChatHistoryContext } from "@/app/contexts/ChatHistoryContext";
import { ChatView } from "@/app/components/assistant/ChatView";
import { getChat } from "@/app/lib/mikeApi";

export function WorkspaceChat({ id, projectId }: { id: string; projectId?: string }) {
    const router = useRouter();

    const { setCurrentChatId, newChatMessages, setNewChatMessages } =
        useChatHistoryContext();

    const initialMessages = newChatMessages ?? [];
    const { messages, isResponseLoading, handleChat, setMessages, cancel } =
        useAssistantChat({ initialMessages, chatId: id, projectId });

    const hasAutoSent = useRef(false);
    const [generation, setGeneration] = useState<string | null>(null);

    useEffect(() => {
        setCurrentChatId(id);
    }, [id, setCurrentChatId]);

    useEffect(() => {
        if (initialMessages.length > 0) {
            if (newChatMessages) setNewChatMessages(null);
            return;
        }
        let active = true;
        let timeout: ReturnType<typeof setTimeout>;
        async function restore() {
            try {
                const saved = await getChat(id);
                if (!active) return;
                if (projectId && saved.chat.project_id !== projectId) {
                    setGeneration("unavailable");
                    return;
                }
                setGeneration(saved.generation ?? null);
                if (saved.messages.length) setMessages(saved.messages);
                else if (!projectId) { router.replace("/assistant"); return; }
                if (saved.generation === "running") timeout = setTimeout(restore, 4000);
            } catch { if (active) setGeneration("unavailable"); }
        }
        void restore();
        return () => { active = false; clearTimeout(timeout); };
    }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (
            newChatMessages &&
            newChatMessages.length === 1 &&
            newChatMessages[0].role === "user" &&
            !hasAutoSent.current &&
            !isResponseLoading &&
            messages.length === 1
        ) {
            hasAutoSent.current = true;
            void handleChat(newChatMessages[0]);
        }
    }, [newChatMessages, messages.length, isResponseLoading]); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <>
        {generation === "interrupted" && <p dir="rtl" role="status" className="p-3 text-sm">توقّف الرد. احتفظنا بآخر جزء محفوظ. راجع أي تعديلات سابقة ثم اكتب طلب متابعة.</p>}
        {generation === "running" && <p dir="rtl" role="status" className="p-3 text-sm">جارٍ استعادة الرد من المحادثة المحفوظة…</p>}
        {generation === "unavailable" && <p dir="rtl" role="status" className="p-3 text-sm">تعذر تحميل المحادثة. حدّث الصفحة لإعادة المحاولة.</p>}
        <ChatView
            messages={messages}
            isResponseLoading={isResponseLoading}
            handleChat={message => { if (generation === "running" || generation === "unavailable") return Promise.resolve(null); setGeneration(null); return handleChat(message); }}
            cancel={cancel}
        /></>
    );
}
