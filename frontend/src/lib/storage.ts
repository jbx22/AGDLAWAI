/**
 * Cloudflare R2 storage utilities for Mike document management.
 * R2 is S3-compatible — uses @aws-sdk/client-s3.
 *
 * Required env vars:
 *   R2_ENDPOINT_URL     — https://<account-id>.r2.cloudflarestorage.com
 *   R2_ACCESS_KEY_ID    — R2 API token (Access Key ID)
 *   R2_SECRET_ACCESS_KEY — R2 API token (Secret Access Key)
 *   R2_BUCKET_NAME      — bucket name (default: "mike")
 */

import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { getSignedUrl as awsGetSignedUrl } from "@aws-sdk/s3-request-presigner";

let cachedClient: S3Client | undefined;

const R2_ENDPOINT = process.env.R2_ENDPOINT_URL || process.env.R2_ENDPOINT;

function getClient(): S3Client {
  if (!cachedClient) {
    cachedClient = new S3Client({
      region: "auto",
      endpoint: R2_ENDPOINT!,
      forcePathStyle: true,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
      },
    });
  }
  return cachedClient;
}

const BUCKET = process.env.R2_BUCKET_NAME?.trim() || "mike";
const LOCAL_STORAGE_ROOT =
  process.env.LOCAL_STORAGE_DIR ?? (process.env.VERCEL ? "/tmp/jbl-uploads" : ".data/uploads");

const r2Configured = Boolean(R2_ENDPOINT && process.env.R2_ACCESS_KEY_ID &&
  process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET_NAME?.trim());
const storageMode = process.env.AGD_DOCUMENT_STORAGE;
export const storageEnabled = storageMode === "local" ? false : r2Configured;

function assertStorageMode() {
  if (storageMode === "r2" && !r2Configured) {
    throw new Error("Private R2 storage is selected but not configured");
  }
}

function requireStorageConfig(): void {
  if (!storageEnabled) {
    throw new Error(
      "R2_ENDPOINT_URL, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY must be set",
    );
  }
}

function localStoragePath(key: string): string {
  const parts = key.split(/[\\/]+/).filter((part) => part && part !== ".");
  if (parts.some((part) => part === "..")) {
    throw new Error("Invalid storage key");
  }
  return [LOCAL_STORAGE_ROOT.replace(/[\\/]+$/, ""), ...parts].join("/");
}

function localStorageDir(filePath: string): string {
  const idx = filePath.lastIndexOf("/");
  return idx >= 0 ? filePath.slice(0, idx) : ".";
}

// ---------------------------------------------------------------------------
// Upload
// ---------------------------------------------------------------------------

export async function uploadFile(
  key: string,
  content: ArrayBuffer,
  contentType: string,
): Promise<void> {
  const owner = /^(?:documents|generated|converted-pdfs)\/([0-9a-f-]{36})\//i.exec(key)?.[1];
  if (owner) {
    return db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock_shared(hashtext(${"agd-erasure:" + owner}))`);
      const [record] = await tx.execute<{blocked:boolean}>(sql`select exists(
        select 1 from account_erasure_requests where user_id=${owner}::uuid and status<>'challenge' and coalesce(reason,'') not in ('privileged_account','shared_handover')
      ) as blocked`);
      if(record?.blocked) throw new Error("Account deletion pending");
      await putFile(key,content,contentType);
    });
  }
  return putFile(key,content,contentType);
}

async function putFile(key:string,content:ArrayBuffer,contentType:string):Promise<void> {
  assertStorageMode();
  if (!storageEnabled) {
    const { mkdir, writeFile } = await import("node:fs/promises");
    const filePath = localStoragePath(key);
    await mkdir(localStorageDir(filePath), { recursive: true });
    await writeFile(filePath, Buffer.from(content));
    return;
  }
  requireStorageConfig();
  const client = getClient();
  await client.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: Buffer.from(content),
      ContentType: contentType,
    }),
  );
}

// ---------------------------------------------------------------------------
// Download
// ---------------------------------------------------------------------------

export async function downloadFile(key: string): Promise<ArrayBuffer | null> {
  assertStorageMode();
  if (!storageEnabled) {
    try {
      const { readFile } = await import("node:fs/promises");
      const bytes = await readFile(localStoragePath(key));
      return bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ) as ArrayBuffer;
    } catch {
      return null;
    }
  }
  try {
    const client = getClient();
    const response = await client.send(
      new GetObjectCommand({ Bucket: BUCKET, Key: key }),
    );
    if (!response.Body) return null;
    const bytes = await response.Body.transformToByteArray();
    return bytes.buffer as ArrayBuffer;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Delete
// ---------------------------------------------------------------------------

export async function deleteFile(key: string): Promise<void> {
  assertStorageMode();
  if (!storageEnabled) {
    try {
      const { unlink } = await import("node:fs/promises");
      await unlink(localStoragePath(key));
    } catch {
      // Missing local files should not block document deletion.
    }
    return;
  }
  const client = getClient();
  await client.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
}

// ---------------------------------------------------------------------------
// Signed URL (pre-signed for temporary direct access)
// ---------------------------------------------------------------------------

export async function getSignedUrl(
  key: string,
  expiresIn = 3600,
  downloadFilename?: string,
): Promise<string | null> {
  assertStorageMode();
  if (!storageEnabled) return null;
  try {
    const client = getClient();
    // Override the response Content-Disposition so the browser uses this
    // filename on download, instead of the last path segment of the R2 key
    // (which includes the document UUID). The `download` attribute on <a>
    // is ignored for cross-origin URLs, so we have to set it server-side.
    const responseContentDisposition = downloadFilename
      ? buildContentDisposition("attachment", downloadFilename)
      : undefined;
    const command = new GetObjectCommand({
      Bucket: BUCKET,
      Key: key,
      ResponseContentDisposition: responseContentDisposition,
    });
    return await awsGetSignedUrl(client, command, { expiresIn });
  } catch {
    return null;
  }
}

export function normalizeDownloadFilename(name: string): string {
  const trimmed = name.trim();
  const base = trimmed || "download";
  return base.replace(/[\x00-\x1F\x7F]/g, "_").replace(/[\\/]/g, "_");
}

export function sanitizeDispositionFilename(name: string): string {
  return normalizeDownloadFilename(name)
    .replace(/["\\]/g, "_")
    .replace(/[^\x20-\x7E]/g, "_");
}

export function encodeRFC5987(str: string): string {
  return encodeURIComponent(str).replace(
    /['()*]/g,
    (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase(),
  );
}

export function buildContentDisposition(
  kind: "inline" | "attachment",
  filename: string,
): string {
  const normalized = normalizeDownloadFilename(filename);
  return `${kind}; filename="${sanitizeDispositionFilename(normalized)}"; filename*=UTF-8''${encodeRFC5987(normalized)}`;
}

// ---------------------------------------------------------------------------
// Storage key helpers
// ---------------------------------------------------------------------------

export function storageKey(
  userId: string,
  docId: string,
  filename: string,
): string {
  return `documents/${userId}/${docId}/source${storageExtension(filename, ".bin")}`;
}

export function pdfStorageKey(
  userId: string,
  docId: string,
  stem: string,
): string {
  return `documents/${userId}/${docId}/${stem}.pdf`;
}

export function generatedDocKey(
  userId: string,
  docId: string,
  filename: string,
): string {
  return `generated/${userId}/${docId}/generated${storageExtension(filename, ".docx")}`;
}

export function versionStorageKey(
  userId: string,
  docId: string,
  versionSlug: string,
  filename: string,
): string {
  return `documents/${userId}/${docId}/versions/${versionSlug}${storageExtension(filename, ".bin")}`;
}

function storageExtension(filename: string, fallback: string): string {
  const lastDot = filename.lastIndexOf(".");
  if (lastDot < 0) return fallback;
  const ext = filename.slice(lastDot).toLowerCase();
  return /^\.[a-z0-9]{1,16}$/.test(ext) ? ext : fallback;
}

// Called only after the account is frozen and its exact UUID checked.
export async function eraseUserStorage(userId:string):Promise<void> {
  if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(userId))throw Error("Invalid owner");
  assertStorageMode();
  const prefixes=["documents/","generated/","converted-pdfs/"].map(p=>p+userId+"/");
  for(const prefix of prefixes){
    if(!storageEnabled) {
      const {rm}=await import("node:fs/promises");
      await rm(localStoragePath(prefix),{recursive:true,force:true});
      continue;
    }
    const client=getClient();
    // Re-list from the beginning; avoids cursor misses while deleting. Fail closed on malformed listing.
    for(let i=0;i<10000;i++){
      const page=await client.send(new ListObjectsV2Command({Bucket:BUCKET,Prefix:prefix,MaxKeys:1000}));
      const keys=(page.Contents??[]).map(row=>row.Key);
      if(keys.some(k=>!k?.startsWith(prefix)))throw Error("Unexpected storage prefix");
      if(keys.length===0){if(page.IsTruncated)throw Error("Unexpected listing");break;}
      for(const Key of keys)await client.send(new DeleteObjectCommand({Bucket:BUCKET,Key}));
      if(i===9999)throw Error("Storage erasure incomplete");
    }
  }
}
