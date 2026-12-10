import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { loadReviewDocuments, requireTabularReviewAccess } from "../_helpers";
import { validateReviewInputs, presentReview } from "@/lib/tabularWorkflow";
import { requireAuth } from "@/app/api/auth-helpers";
import { db } from "@/db";
import { tabularReviews } from "@/db/schema";
import { errorToResponse } from "@/lib/http-error";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ reviewId: string }> }) {
  try {
    const { reviewId } = await params;
    const result = await requireTabularReviewAccess(reviewId);
    if (result.error) return result.error;
    const { review, userId, userEmail } = result;
    const { cells, docs } = await loadReviewDocuments(review, userId, userEmail);
    return NextResponse.json({
      review: { ...presentReview(review), is_owner: review.user_id === userId, shared_with: review.shared_with || [] },
      cells,
      documents: docs.map((doc) => ({ ...doc, storage_path: null, pdf_storage_path: null })),
    });
  } catch (err) {
    const response = errorToResponse(err);
    if (response) return response;
    console.error("GET /api/tabular-review/[reviewId] error:", err);
    return NextResponse.json({ detail: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ reviewId: string }> }) {
  try {
    const { userId, userEmail } = await requireAuth();
    const { reviewId } = await params;
    const body = await req.json();
    await validateReviewInputs(userId, userEmail, body.project_id, body.document_ids);
    const values: Partial<typeof tabularReviews.$inferInsert> = { updated_at: new Date() };
    if ("title" in body) values.title = String(body.title || "").trim() || null;
    if ("columns_config" in body) values.columns_config = body.columns_config ?? null;
    if ("document_ids" in body) values.document_ids = body.document_ids ?? [];
    if ("project_id" in body) values.project_id = body.project_id || null;
    if ("shared_with" in body && Array.isArray(body.shared_with)) values.shared_with = body.shared_with.map((email: unknown) => String(email).trim().toLowerCase()).filter(Boolean);
    const [review] = await db.update(tabularReviews).set(values).where(and(eq(tabularReviews.id, reviewId), eq(tabularReviews.user_id, userId))).returning();
    if (!review) return NextResponse.json({ detail: "Review not found" }, { status: 404 });
    return NextResponse.json({ ...presentReview(review), is_owner: true, shared_with: review.shared_with || [] });
  } catch (err) {
    const response = errorToResponse(err);
    if (response) return response;
    console.error("PATCH /api/tabular-review/[reviewId] error:", err);
    return NextResponse.json({ detail: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ reviewId: string }> }) {
  try {
    const { userId } = await requireAuth();
    const { reviewId } = await params;
    await db.delete(tabularReviews).where(and(eq(tabularReviews.id, reviewId), eq(tabularReviews.user_id, userId)));
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    const response = errorToResponse(err);
    if (response) return response;
    console.error("DELETE /api/tabular-review/[reviewId] error:", err);
    return NextResponse.json({ detail: "Internal server error" }, { status: 500 });
  }
}
