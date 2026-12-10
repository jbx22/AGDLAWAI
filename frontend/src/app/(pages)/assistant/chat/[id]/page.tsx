import { WorkspaceChat } from "@/app/components/assistant/WorkspaceChat";

export default async function AssistantChatPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return <WorkspaceChat key={id} id={id} />;
}
