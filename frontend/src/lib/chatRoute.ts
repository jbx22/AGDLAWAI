import { saudiLegalContext } from "./legal/saudiSources";
/**
 * Chat route helpers — PostgreSQL-backed.
 *
 * Replaces the old Drizzle implementations with direct PostgreSQL queries.
 */

import { NextResponse } from "next/server";
import { serverQueries } from "@/db";
import { requireAuth, type AuthUser } from "@/app/api/auth-helpers";
import {
  buildDocContext,
  buildMessages,
  buildProjectDocContext,
  buildWorkflowStore,
  enrichWithPriorEvents,
  extractAnnotations,
  runLLMStream,
  type ChatMessage,
} from "@/lib/chatTools";
import { createServerQueries } from "@/lib/postgresQueries";
import { getUserModelSettings } from "@/lib/userSettings";
import { getPersonalApiKeys } from "@/lib/userApiKeys";
import { completeText, DEFAULT_MAIN_MODEL, resolveModel } from "@/lib/llm";
import { reserveChatCredit } from "@/lib/billing/consumeCredit";

type AccessibleChat = {
  id: string;
  title: string | null;
  user_id: string;
  project_id: string | null;
};

function errorResponse(err: unknown, context: string) {
  if (err instanceof Response) return err;
  if (
    err &&
    typeof err === "object" &&
    "status" in err &&
    "message" in err
  ) {
    const status = Number((err as { status?: number }).status) || 500;
    return NextResponse.json(
      { detail: String((err as { message?: unknown }).message) },
      { status }
    );
  }
  console.error(context, err);
  return NextResponse.json(
    { detail: "Internal server error" },
    { status: 500 }
  );
}

function parseMessages(value: unknown): ChatMessage[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const messages: ChatMessage[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const row = item as Record<string, unknown>;
    if (typeof row.role !== "string") return null;
    messages.push({
      role: row.role,
      content: typeof row.content === "string" ? row.content : "",
      files: Array.isArray(row.files)
        ? (row.files as { filename: string; document_id?: string }[])
        : undefined,
      workflow:
        row.workflow && typeof row.workflow === "object"
          ? (row.workflow as { id: string; title: string })
          : undefined,
    });
  }
  return messages;
}

export async function canAccessProject(
  projectId: string,
  authUser: AuthUser
): Promise<boolean> {
  const { data: project } = await serverQueries
    .from("projects")
    .select("id, user_id, shared_with")
    .eq("id", projectId)
    .maybeSingle();

  if (!project) return false;
  if (project.user_id === authUser.userId) return true;

  const shared = Array.isArray(project.shared_with)
    ? project.shared_with
    : [];
  return shared
    .map(String)
    .map((email: string) => email.toLowerCase())
    .includes(authUser.userEmail);
}

export async function getAccessibleChat(
  chatId: string,
  authUser: AuthUser
): Promise<AccessibleChat | null> {
  const { data: chat } = await serverQueries
    .from("chats")
    .select("id, title, user_id, project_id")
    .eq("id", chatId)
    .maybeSingle();

  if (!chat) return null;
  if (chat.user_id === authUser.userId) return chat;
  if (
    chat.project_id &&
    (await canAccessProject(chat.project_id, authUser))
  )
    return chat;
  return null;
}

export async function listChats() {
  try {
    const authUser = await requireAuth();
    const { data: rows } = await serverQueries
      .from("chats")
      .select("id, project_id, user_id, title, created_at")
      .eq("user_id", authUser.userId)
      .order("created_at", { ascending: false });

    return NextResponse.json(rows ?? []);
  } catch (err) {
    return errorResponse(err, "GET /api/chat error:");
  }
}

export async function createChat(projectId?: string | null) {
  const authUser = await requireAuth();
  const resolvedProjectId = projectId || null;
  if (
    resolvedProjectId &&
    !(await canAccessProject(resolvedProjectId, authUser))
  ) {
    return NextResponse.json(
      { detail: "Project not found" },
      { status: 404 }
    );
  }

  const { data: chat, error } = await serverQueries
    .from("chats")
    .insert({
      user_id: authUser.userId,
      project_id: resolvedProjectId,
      title: null,
    })
    .select("id")
    .single();

  if (error || !chat) {
    return errorResponse(error, "createChat");
  }
  return NextResponse.json({ id: chat.id });
}

export async function streamAssistantChat(
  req: Request,
  projectId?: string
) {
  const authUser = await requireAuth();
  const body = (await req.json()) as Record<string, unknown>;
  const messages = parseMessages(body.messages);
  if (!messages) {
    return NextResponse.json(
      { detail: "messages must be a non-empty array" },
      { status: 400 }
    );
  }

  const requestedChatId =
    typeof body.chat_id === "string" && body.chat_id.trim()
      ? body.chat_id.trim()
      : null;
  const requestedProjectId =
    projectId ||
    (typeof body.project_id === "string" && body.project_id.trim()
      ? body.project_id.trim()
      : null);
  const model = resolveModel(
    typeof body.model === "string" ? body.model : undefined,
    DEFAULT_MAIN_MODEL
  );

  let chatId = requestedChatId;
  let chatTitle: string | null = null;
  let resolvedProjectId = requestedProjectId;

  if (chatId) {
    const existing = await getAccessibleChat(chatId, authUser);
    if (!existing)
      return NextResponse.json(
        { detail: "Chat not found" },
        { status: 404 }
      );
    if (
      requestedProjectId &&
      requestedProjectId !== existing.project_id
    ) {
      return NextResponse.json(
        { detail: "project_id does not match chat" },
        { status: 400 }
      );
    }
    resolvedProjectId = existing.project_id;
    chatTitle = existing.title;
  } else {
    if (
      resolvedProjectId &&
      !(await canAccessProject(resolvedProjectId, authUser))
    ) {
      return NextResponse.json(
        { detail: "Project not found" },
        { status: 404 }
      );
    }
    const { data: created, error: createErr } = await serverQueries
      .from("chats")
      .insert({
        user_id: authUser.userId,
        project_id: resolvedProjectId,
        title: null,
      })
      .select("id, title")
      .single();

    if (createErr || !created) {
      return errorResponse(createErr, "streamAssistantChat create");
    }
    chatId = created.id;
    chatTitle = created.title;
  }

  const apiKeys = await getPersonalApiKeys(authUser.userId);
  const reservation = await reserveChatCredit(authUser.userId, model, apiKeys);
  if (!reservation.ok) return NextResponse.json({ detail: reservation.detail }, { status: reservation.status });

  if (!chatId) return NextResponse.json({ detail: "Chat could not be initialized" }, { status: 500 });
  const activeChatId = chatId;
  const lastUser = [...messages]
    .reverse()
    .find((message) => message.role === "user");
  if (lastUser) {
    await serverQueries.from("chat_messages").insert({
      chat_id: activeChatId,
      role: "user",
      content: lastUser.content,
      files: lastUser.files ?? null,
    });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (line: string) =>
        controller.enqueue(encoder.encode(line));
      try {
        write(
          `data: ${JSON.stringify({ type: "chat_id", chatId })}\n\n`
        );
        const serverQueries = createServerQueries();
        const workflowStore = await buildWorkflowStore(
          authUser.userId,
          authUser.userEmail,
          serverQueries
        );

        const { docIndex, docStore } = resolvedProjectId
          ? await buildProjectDocContext(
              resolvedProjectId,
              authUser.userId,
              serverQueries
            )
          : await buildDocContext(
              messages,
              authUser.userId,
              serverQueries,
              chatId
            );
        const docAvailability = Object.entries(docIndex).map(
          ([doc_id, info]) => ({
            doc_id,
            filename: info.filename,
          })
        );
        const enrichedMessages = await enrichWithPriorEvents(
          messages,
          chatId,
          serverQueries,
          docIndex
        );
        const apiMessages = buildMessages(enrichedMessages, docAvailability, saudiLegalContext(lastUser?.content));

        const { fullText, events } = await runLLMStream({
          apiMessages,
          docStore,
          docIndex,
          userId: authUser.userId,
          db: serverQueries,
          write,
          workflowStore,
          model,
          apiKeys,
          projectId: resolvedProjectId ?? undefined,
        });

        const annotations = extractAnnotations(fullText, docIndex, events);

        // Save assistant response
        await serverQueries.from("chat_messages").insert({
          chat_id: chatId,
          role: "assistant",
          content: events.length ? events : null,
          annotations: annotations.length ? annotations : null,
        });

        if (!chatTitle && lastUser?.content) {
          await serverQueries
            .from("chats")
            .update({ title: lastUser.content.slice(0, 120) })
            .eq("id", activeChatId);
        }
      } catch (err) {
        console.error("POST /api/chat stream error:", err);
        write(
          `data: ${JSON.stringify({
            type: "error",
            message: "Stream error",
          })}\n\n`
        );
        write("data: [DONE]\n\n");
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

export async function generateChatTitle(chatId: string, message: string) {
  try {
    const authUser = await requireAuth();
    const chat = await getAccessibleChat(chatId, authUser);
    if (!chat)
      return NextResponse.json(
        { detail: "Chat not found" },
        { status: 404 }
      );

    const serverQueries = createServerQueries();
    const { title_model, api_keys } = await getUserModelSettings(
      authUser.userId,
      serverQueries
    );
    const titleText = await completeText({
      model: title_model,
      user: `Generate a concise title of 3 to 6 words for this legal assistant chat. Return only the title.\n\nMessage: ${message.slice(0, 500)}`,
      maxTokens: 64,
      apiKeys: api_keys,
    });
    const title = titleText.trim() || message.slice(0, 60);

    await serverQueries
      .from("chats")
      .update({ title })
      .eq("id", chatId);
    return NextResponse.json({ title });
  } catch (err) {
    return errorResponse(
      err,
      "POST /api/chat/[chatId]/generate-title error:"
    );
  }
}

export async function renameChat(chatId: string, title: string) {
  const authUser = await requireAuth();
  const chat = await getAccessibleChat(chatId, authUser);
  if (!chat || chat.user_id !== authUser.userId) {
    return NextResponse.json(
      { detail: "Chat not found" },
      { status: 404 }
    );
  }

  const { error } = await serverQueries
    .from("chats")
    .update({ title })
    .eq("id", chatId)
    .eq("user_id", authUser.userId);

  if (error) {
    return errorResponse(error, "renameChat");
  }
  return NextResponse.json({ id: chatId, title });
}
