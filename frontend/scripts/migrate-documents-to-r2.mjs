import { readdir, readFile } from "node:fs/promises";
import { resolve, relative, sep } from "node:path";
import { createHash } from "node:crypto";
import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";

const root = process.env.LOCAL_STORAGE_DIR;
const bucket = process.env.R2_BUCKET_NAME;
const endpoint = process.env.R2_ENDPOINT_URL;
const accessKeyId = process.env.R2_ACCESS_KEY_ID;
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
if (!root || !bucket || !endpoint || !accessKeyId || !secretAccessKey) throw new Error("Set the source directory and bucket-scoped R2 credentials.");
if (new URL(endpoint).protocol !== "https:" || !new URL(endpoint).hostname.endsWith(".r2.cloudflarestorage.com")) throw new Error("Use an HTTPS R2 endpoint.");
const client = new S3Client({region:"auto", endpoint, forcePathStyle:true, credentials:{accessKeyId, secretAccessKey}});
const apply = process.argv.includes("--apply");
const base = resolve(root);
const sha = data => createHash("sha256").update(data).digest("hex");
let scanned=0, copied=0, verified=0, pending=0;
async function walk(dir) {
  for (const entry of await readdir(dir,{withFileTypes:true})) {
    const full=resolve(dir,entry.name);
    if (entry.isSymbolicLink()) throw new Error("Unexpected symbolic link in source volume.");
    if (entry.isDirectory()) { await walk(full); continue; }
    if (!entry.isFile()) throw new Error("Unexpected non-file in source volume.");
    const key=relative(base,full).split(sep).join("/");
    if (!key || key.startsWith("../")) throw new Error("Invalid source key.");
    const body=await readFile(full); scanned++;
    const params={Bucket:bucket,Key:key};
    let remote;
    try { remote=await client.send(new GetObjectCommand(params)); }
    catch(error) {
      if (error?.$metadata?.httpStatusCode!==404 && error?.name!=="NoSuchKey") throw error;
    }
    if (!remote) {
      if (!apply) { pending++; continue; }
      await client.send(new PutObjectCommand({...params,Body:body,IfNoneMatch:"*"}));
      copied++; remote=await client.send(new GetObjectCommand(params));
    }
    if (!remote.Body || sha(await remote.Body.transformToByteArray())!==sha(body)) throw new Error("R2 object differs from source. Stop and reconcile without overwriting.");
    verified++;
  }
}
try { await walk(base); console.log(JSON.stringify({mode:apply?"apply":"dry-run",scanned,copied,verified,pending})); }
catch { console.error("Migration stopped; verify credentials, source integrity and target conflicts. Source files were not deleted."); process.exitCode=1; }
