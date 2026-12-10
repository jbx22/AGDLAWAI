import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/app/api/auth-helpers";
import { db } from "@/db";
import { documents } from "@/db/schema";
import { eq, sql, desc, and } from "drizzle-orm";
import { uploadDocumentForUser } from "@/app/api/document-upload";
import { errorToResponse } from "@/lib/http-error";

export const runtime = "nodejs";

// GET /api/single-documents — list user's documents
export async function GET(req: NextRequest) {
  try {
    const { userId } = await requireAuth();

    const docs = await db
      .select({
        id: documents.id,
        user_id: documents.user_id,
        project_id: documents.project_id,
        filename: documents.filename,
        file_type: documents.file_type,
        size_bytes: documents.size_bytes,
        page_count: documents.page_count,
        structure_tree: documents.structure_tree,
        status: documents.status,
        folder_id: documents.folder_id,
        current_version_id: documents.current_version_id,
        created_at: documents.created_at,
        updated_at: documents.updated_at,
      })
      .from(documents)
      .where(
        and(
          eq(documents.user_id, userId),
          sql`${documents.project_id} IS NULL`
        )
      )
      .orderBy(desc(documents.created_at));

    return NextResponse.json(docs);
  } catch (err: any) {
    if (err instanceof Response) throw err;
    console.error("GET /api/single-documents error:", err);
    return NextResponse.json({ detail: "Internal server error" }, { status: 500 });
  }
}

// POST /api/single-documents — upload document
// NOTE: This is a stub - full implementation requires R2 integration
export async function POST(req: NextRequest) {
  try {
    const { userId } = await requireAuth();
    return await uploadDocumentForUser(req, userId, null);
  } catch (err: any) {
    const authError = errorToResponse(err);
    if (authError) return authError;
    console.error("POST /api/single-documents error:", err);
    return NextResponse.json({ detail: "Internal server error" }, { status: 500 });
  }
}

// Individual deletes are handled by the [documentId] route.
export async function DELETE() {
  try {
    await requireAuth();
    return NextResponse.json({ detail: "Document ID required" }, { status: 400 });
  } catch (err) {
    const authError = errorToResponse(err);
    if (authError) return authError;
    console.error("DELETE /api/single-documents error:", err);
    return NextResponse.json({ detail: "Internal server error" }, { status: 500 });
  }
}
