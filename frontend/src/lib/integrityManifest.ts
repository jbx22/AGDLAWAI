import { createHash } from "node:crypto";
export function sha256(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}
export type IntegrityEntry = { document_id:string; version_id:string; filename:string; version_number:number|null; size_bytes:number; sha256:string };
export function createIntegrityManifest(projectId:string, entries:IntegrityEntry[], createdAt:string) {
  const manifest={ format:"agd-integrity-v1", project_id:projectId, created_at:createdAt,
    description:"Unsigned SHA-256 snapshot of selected active document versions; not a signature or proof of legal validity.",
    documents:[...entries].sort((a,b)=>a.document_id.localeCompare(b.document_id)) };
  return { manifest, manifest_sha256:sha256(JSON.stringify(manifest)) };
}
