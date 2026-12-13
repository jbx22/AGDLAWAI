import { checkProjectAccess } from "@/app/api/access";
import { REVIEW_COMMAND } from "./delegatedReview";
import { saudiLegalContext } from "./legal/saudiSources";
/**
 * Chat route helpers — PostgreSQL-backed.
 *
 * Replaces the old Drizzle implementations with direct PostgreSQL queries.
 */

import { NextResponse } from "next/server";
import { db, serverQueries } from "@/db";
import { chatMessages } from "@/db/schema";
import { and, desc, eq, lt, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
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
import { getPersonalApiKeys } from "@/lib/userApiKeys";
import { DEFAULT_MAIN_MODEL, resolveModel } from "@/lib/llm";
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
  if (!Array.isArray(value) || value.length === 0 || value.length > 200) return null;
  const messages: ChatMessage[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const row = item as Record<string, unknown>;
    if (row.role !== "user" && row.role !== "assistant") return null;
    if (typeof row.content === "string" && row.content.length > 200_000) return null;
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
  return (await checkProjectAccess(projectId, authUser.userId, authUser.userEmail)).ok;
}

export async function getAccessibleChat(
  chatId: string,
  authUser: AuthUser
): Promise<AccessibleChat | null> {
  const { data: chat } = await serverQueries
    .from("chats")
    .select("id, title, user_id, project_id, created_at")
    .eq("id", chatId)
    .maybeSingle();

  if (!chat) return null;
  if (!chat.project_id) return chat.user_id === authUser.userId ? chat : null;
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

  const lastUser = [...messages].reverse().find(message => message.role === "user");
  const workflowStore = await buildWorkflowStore(authUser.userId);
  const selection = lastUser?.workflow;
  const workflow = selection && workflowStore.get(selection.id);
  if (selection && !workflow) {
    return NextResponse.json({ detail: "Selected workflow unavailable. Choose another workflow." }, { status: 404 });
  }
  const workflowRef = selection && workflow ? { id: selection.id, title: workflow.title } : null;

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
  if (!chatId) return NextResponse.json({ detail:"Chat unavailable" },{status:500});
  const activeChatId = chatId;
  const requestId = body.request_id ?? randomUUID();
  if (typeof requestId !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(requestId))
    return NextResponse.json({ detail:"Invalid request ID" },{status:400});
  const claim = await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"generation:"+activeChatId}))`);
    await tx.update(chatMessages).set({generation_state:"interrupted"}).where(and(
      eq(chatMessages.chat_id,activeChatId),eq(chatMessages.generation_state,"running"),
      lt(chatMessages.generation_updated_at,new Date(Date.now()-180000))));
    const existing = await tx.select({id:chatMessages.id}).from(chatMessages).where(and(
      eq(chatMessages.chat_id,activeChatId),sql`(${chatMessages.generation_state} = 'running' or ${chatMessages.request_id} = ${requestId}::uuid)`)).limit(1);
    if (existing.length) return {ok:false as const,status:409,detail:"This turn is already recorded or another turn is running."};
    const reservation = await reserveChatCredit(authUser.userId,model,apiKeys,tx);
    if (!reservation.ok) return reservation;
    const [previousAssistant] = await tx.select({ content: chatMessages.content }).from(chatMessages)
      .where(and(eq(chatMessages.chat_id, activeChatId), eq(chatMessages.role, "assistant")))
      .orderBy(desc(chatMessages.created_at)).limit(1);
    if (lastUser) await tx.insert(chatMessages).values({chat_id:activeChatId,role:"user",
      content:lastUser.content,files:lastUser.files ?? null,workflow:workflowRef,created_at:sql`clock_timestamp()`});
    const [row] = await tx.insert(chatMessages).values({chat_id:activeChatId,role:"assistant",content:[],
      generation_state:"running",generation_updated_at:new Date(),request_id:requestId,created_at:sql`clock_timestamp()`}).returning({id:chatMessages.id});
    return {ok:true as const,id:row.id,previousContent:previousAssistant?.content};
  });
  if (!claim.ok) return NextResponse.json({
    detail: claim.detail, code: "code" in claim ? claim.code : undefined,
  }, { status: claim.status });
  const lease = and(eq(chatMessages.id,claim.id),eq(chatMessages.generation_state,"running"));
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let partial = "", saving = false, fenced = false;
      const checkpoint = () => partial ? [{type:"content",text:partial}] : [];
      const timer = setInterval(async () => {
        if (saving) return;
        saving = true;
        try {
          const rows = await db.update(chatMessages).set({content:checkpoint(),generation_updated_at:new Date()})
            .where(lease).returning({id:chatMessages.id});
          if (!rows.length) fenced = true;
        } catch { /* Finalization rechecks the lease. */ }
        finally { saving = false; }
      },5000);
      const emit = (line:string) => controller.enqueue(encoder.encode(line));
      const write = (line:string) => {
        if (fenced || req.signal.aborted) throw new Error("Generation interrupted");
        if (line === "data: [DONE]\n\n") return;
        if (line.startsWith("data: {")) {
          const event = JSON.parse(line.slice(6));
          if (event.type === "content_delta" && typeof event.text === "string") partial = (partial + event.text).slice(0,200000);
        }
        emit(line);
      };
      try {
        write(
          `data: ${JSON.stringify({ type: "chat_id", chatId })}\n\n`
        );
        const serverQueries = createServerQueries();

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
        const enrichedMessages = enrichWithPriorEvents(messages, claim.previousContent, docIndex);
        const apiMessages = buildMessages(enrichedMessages, docAvailability, saudiLegalContext(lastUser?.content), docIndex, workflowStore);

        const { fullText, events, citations } = await runLLMStream({
          apiMessages,
          allowDelegation: lastUser?.content?.startsWith(REVIEW_COMMAND) === true,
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

        const annotations = extractAnnotations(fullText, docIndex, events, citations);

        const saved = await db.update(chatMessages).set({content:events.length ? events : checkpoint(),
          annotations:annotations.length ? annotations : null,generation_state:"completed",generation_updated_at:new Date()})
          .where(lease).returning({id:chatMessages.id});
        if (!saved.length) throw new Error("Generation interrupted");

        if (!chatTitle && lastUser?.content) {
          await serverQueries
            .from("chats")
            .update({ title: lastUser.content.slice(0, 120) })
            .eq("id", activeChatId);
        }
        emit("data: [DONE]\n\n");
      } catch {
        await db.update(chatMessages).set({content:checkpoint(),generation_state:"interrupted",generation_updated_at:new Date()}).where(lease);
        try { emit('data: {"type":"error","message":"Generation interrupted"}\n\n'); } catch { /* Reader disconnected. */ }
      } finally {
        clearInterval(timer);
        try { controller.close(); } catch { /* Reader disconnected. */ }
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
    const title = message.trim().slice(0, 80) || "AGD LAW AI";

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
