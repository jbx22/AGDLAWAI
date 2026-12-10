import { createHash, createPrivateKey, createPublicKey, sign } from "node:crypto";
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

export function signIntegrityManifest(snapshot: ReturnType<typeof createIntegrityManifest>, pem?: string) {
  if (!pem?.trim()) return snapshot;
  const key = createPrivateKey(pem.replace(/\\n/g,"\n"));
  if (key.asymmetricKeyType !== "ed25519") throw new Error("Ed25519 manifest signing key required");
  const publicKey = createPublicKey(key);
  const manifest = {...snapshot.manifest,format:"agd-integrity-v2",
    description:"AGD server attestation of the listed document version hashes at export time."};
  const bytes = Buffer.from(JSON.stringify(manifest),"utf8");
  return {manifest,manifest_sha256:sha256(bytes),attestation:{
    algorithm:"Ed25519",signed_bytes:"UTF-8 JSON.stringify(manifest)",
    public_key_sha256:sha256(publicKey.export({format:"der",type:"spki"})),
    public_key_pem:publicKey.export({format:"pem",type:"spki"}).toString(),
    signature:sign(null,bytes,key).toString("base64")
  }};
}
