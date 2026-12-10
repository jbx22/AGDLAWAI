import { WorkspaceChat } from "@/app/components/assistant/WorkspaceChat";

export default async function ProjectChatPage({ params }: { params: Promise<{ id: string; chatId: string }> }) {
    const { id, chatId } = await params;
    return <WorkspaceChat key={chatId} id={chatId} projectId={id} />;
}
