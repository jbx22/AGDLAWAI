import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/app/api/auth-helpers";
import { ensureDocAccess } from "@/app/api/access";
import { db } from "@/db";
import { documents } from "@/db/schema";
import { inArray } from "drizzle-orm";
import { downloadFile, normalizeDownloadFilename } from "@/lib/storage";
import { createDocumentArchive } from "@/lib/documentArchive";
import { errorToResponse } from "@/lib/http-error";
import { loadActiveVersion } from "../_helpers";

const documentIdPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export async function POST(req: NextRequest) {
  try {
    const { userId, userEmail } = await requireAuth();
    const body = (await req.json().catch(() => null)) as { document_ids?: unknown } | null;
    const ids = body?.document_ids;
    if (!Array.isArray(ids) || !ids.length ||
      !ids.every((id): id is string => typeof id === "string" && documentIdPattern.test(id))) {
      return NextResponse.json({ detail: "Select valid document IDs" }, { status: 400 });
    }
    const documentIds = [...new Set(ids.map(id => id.toLowerCase()))];

    const rows = await db.select().from(documents).where(inArray(documents.id, documentIds));
    const access = await Promise.all(rows.map(doc => ensureDocAccess(doc, userId, userEmail)));
    if (rows.length !== documentIds.length || access.some(result => !result.ok)) {
      return NextResponse.json({ detail: "Selected documents unavailable" }, { status: 404 });
    }

    const byId = new Map(rows.map(doc => [doc.id, doc]));
    const results = await Promise.all(
      documentIds.map(async id => {
        const doc = byId.get(id)!;
        const version = await loadActiveVersion(doc.id, doc.current_version_id);
        if (!version) return null;
        const bytes = await downloadFile(version.storage_path);
        return bytes ? { filename: normalizeDownloadFilename(doc.filename), bytes } : null;
      }),
    );
    const files = results.filter(file => file !== null);
    if (files.length !== documentIds.length) {
      return NextResponse.json({ detail: "A selected document has no downloadable file" }, { status: 409 });
    }
    const content = await createDocumentArchive(files);
    return new NextResponse(new Uint8Array(content), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="documents.zip"',
      },
    });
  } catch (err) {
    const response = errorToResponse(err);
    if (response) return response;
    console.error("POST /api/single-documents/download-zip error:", err);
    return NextResponse.json({ detail: "Internal server error" }, { status: 500 });
  }
}
