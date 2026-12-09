import { NextResponse } from "next/server";
import { requireAuth } from "@/app/api/auth-helpers";
import { checkProjectAccess } from "@/app/api/access";
import { errorToResponse } from "@/lib/http-error";
import { db } from "@/db";
import { documents, documentVersions, projectIntegrityExports } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { downloadFile } from "@/lib/storage";
import { signIntegrityManifest, createIntegrityManifest, sha256, type IntegrityEntry } from "@/lib/integrityManifest";

export const runtime = "nodejs";
export async function GET(_req: Request, {params}: {params:Promise<{id:string}>}) {
  try {
    const {userId,userEmail}=await requireAuth();
    const {id}=await params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({detail:"Project not found"},{status:404});
    const access=await checkProjectAccess(id,userId,userEmail);
    if(!access.ok||!access.isOwner) return NextResponse.json({detail:"Project not found"},{status:404});
    const rows=await db.select({id:documents.id, filename:documents.filename, bytes:documents.size_bytes, status:documents.status,
      version:documentVersions.id, versionNumber:documentVersions.version_number, storagePath:documentVersions.storage_path})
      .from(documents).leftJoin(documentVersions,and(eq(documents.current_version_id,documentVersions.id),eq(documents.id,documentVersions.document_id)))
      .where(eq(documents.project_id,id)).limit(31);
    if(rows.length>30) return NextResponse.json({detail:"Manifest limited to 30 documents per project"},{status:413});
    const entries:IntegrityEntry[]=[];
    let total=0;
    for(const row of rows) {
      if(row.status!=="ready" || !row.version || !row.storagePath) return NextResponse.json({detail:"A document is not ready; no complete manifest was produced"},{status:409});
      if(row.bytes>25*1024*1024 || total+row.bytes>100*1024*1024) return NextResponse.json({detail:"Manifest size limit exceeded"},{status:413});
      const bytes=await downloadFile(row.storagePath);
      if(!bytes) return NextResponse.json({detail:"Document unavailable; no complete manifest was produced"},{status:409});
      total+=bytes.byteLength;
      if(bytes.byteLength>25*1024*1024 || total>100*1024*1024) return NextResponse.json({detail:"Manifest size limit exceeded"},{status:413});
      entries.push({document_id:row.id, version_id:row.version, filename:row.filename, version_number:row.versionNumber, size_bytes:bytes.byteLength, sha256:sha256(new Uint8Array(bytes))});
    }
    // Snapshot records are metadata only; never persist document bytes or storage credentials.
    const result=signIntegrityManifest(createIntegrityManifest(id,entries,new Date().toISOString()),process.env.AGD_MANIFEST_SIGNING_KEY);
    // Reconfirm project ownership immediately before recording the export.
    const current=await checkProjectAccess(id,userId,userEmail);
    if(!current.ok||!current.isOwner) return NextResponse.json({detail:"Project not found"},{status:404});
    await db.insert(projectIntegrityExports).values({project_id:id,user_id:userId,manifest_sha256:result.manifest_sha256,document_count:entries.length});
    return NextResponse.json(result,{headers:{"Cache-Control":"private, no-store","Content-Disposition":'attachment; filename="agd-integrity-manifest.json"',"X-Content-Type-Options":"nosniff"}});
  } catch(err) { return errorToResponse(err)??NextResponse.json({detail:"Integrity export unavailable"},{status:503}); }
}
