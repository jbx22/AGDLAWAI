import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/app/api/auth-helpers";
import { db } from "@/db";
import { chats, chatMessages } from "@/db/schema";
import { renameChat } from "@/lib/chatRoute";
import { errorToResponse } from "@/lib/http-error";
import { eq, and } from "drizzle-orm";

export const runtime = "nodejs";

// GET /api/chat/[chatId] — get specific chat
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ chatId: string }> }
) {
  try {
    const { userId } = await requireAuth();
    const { chatId } = await params;

    const chat = await db
      .select({
        id: chats.id,
        project_id: chats.project_id,
        user_id: chats.user_id,
        title: chats.title,
        created_at: chats.created_at,
      })
      .from(chats)
      .where(and(eq(chats.id, chatId), eq(chats.user_id, userId)))
      .limit(1);

    if (!chat[0]) {
      return NextResponse.json({ detail: "Chat not found" }, { status: 404 });
    }

    const msgs = await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.chat_id, chatId))
      .orderBy(chatMessages.created_at);

    const last = msgs.at(-1);
    const generation = last?.generation_state === "running" && last.generation_updated_at &&
      last.generation_updated_at.getTime() < Date.now() - 180000 ? "interrupted" : last?.generation_state;
    return NextResponse.json({chat:chat[0],messages:msgs,generation},{headers:{"Cache-Control":"private, no-store"}});
  } catch (err: any) {
    const response = errorToResponse(err);
    if (response) return response;
    console.error("GET /api/chat/[chatId] error:", err);
    return NextResponse.json({ detail: "Internal server error" }, { status: 500 });
  }
}

// DELETE /api/chat/[chatId] — delete chat
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ chatId: string }> }
) {
  try {
    const { userId } = await requireAuth();
    const { chatId } = await params;

    // The owner-qualified parent delete cascades atomically to its messages.
    const removed = await db.delete(chats)
      .where(and(eq(chats.id, chatId), eq(chats.user_id, userId))).returning({id:chats.id});
    if (!removed.length) return NextResponse.json({detail:"Chat not found"}, {status:404});

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    const response = errorToResponse(err);
    if (response) return response;
    console.error("DELETE /api/chat/[chatId] error:", err);
    return NextResponse.json({ detail: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ chatId: string }> }
) {
  try {
    const { chatId } = await params;
    const body = await req.json();
    const title = String(body.title ?? "").trim();
    if (!title) {
      return NextResponse.json({ detail: "title is required" }, { status: 400 });
    }
    return renameChat(chatId, title);
  } catch (err: any) {
    const response = errorToResponse(err);
    if (response) return response;
    console.error("PATCH /api/chat/[chatId] error:", err);
    return NextResponse.json({ detail: "Internal server error" }, { status: 500 });
  }
}
