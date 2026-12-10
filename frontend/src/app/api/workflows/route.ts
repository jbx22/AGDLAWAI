import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/app/api/auth-helpers";
import { db } from "@/db";
import { workflows } from "@/db/schema";
import { accessibleWorkflows } from "@/lib/workflowAccess";
import { errorToResponse } from "@/lib/http-error";

// GET /api/workflows
export async function GET(req: NextRequest) {
  try {
    const { userId } = await requireAuth();
    const type = req.nextUrl.searchParams.get("type");
    return NextResponse.json(await accessibleWorkflows(userId, { type }));
  } catch (err: any) {
    const response = errorToResponse(err);
    if (response) return response;
    console.error("GET /api/workflows error:", err);
    return NextResponse.json({ detail: "Internal server error" }, { status: 500 });
  }
}

// POST /api/workflows — create workflow
export async function POST(req: NextRequest) {
  try {
    const { userId } = await requireAuth();
    const body = await req.json();

    const title = String(body.title || "").trim();
    if (!title) {
      return NextResponse.json({ detail: "Title is required" }, { status: 400 });
    }

    const type = body.type ?? "assistant";
    if (type !== "assistant" && type !== "tabular") {
      return NextResponse.json({ detail: "Choose an assistant or tabular workflow" }, { status: 400 });
    }
    const [workflow] = await db
      .insert(workflows)
      .values({
        user_id: userId,
        title,
        type,
        prompt_md: body.prompt_md || null,
        columns_config: body.columns_config || null,
        practice: body.practice || null,
        is_system: false,
      })
      .returning();

    return NextResponse.json(workflow);
  } catch (err: any) {
    const response = errorToResponse(err);
    if (response) return response;
    console.error("POST /api/workflows error:", err);
    return NextResponse.json({ detail: "Internal server error" }, { status: 500 });
  }
}
