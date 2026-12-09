import test from "node:test";
import assert from "node:assert/strict";
import {sha256,createIntegrityManifest} from "../src/lib/integrityManifest.ts";
const entry=(id,content)=>({document_id:id,version_id:"version",filename:id+".pdf",version_number:1,size_bytes:Buffer.byteLength(content),sha256:sha256(content)});
test("standard SHA-256 digest",()=>assert.equal(sha256("abc"),"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"));
test("manifest canonical ordering and self-verifiable digest",()=>{const a=entry("a","contract"),b=entry("b","schedule");const x=createIntegrityManifest("p",[b,a],"2026-01-01");const y=createIntegrityManifest("p",[a,b],"2026-01-01");assert.deepEqual(x,y);assert.equal(sha256(JSON.stringify(x.manifest)),x.manifest_sha256);assert.notEqual(createIntegrityManifest("p",[entry("a","changed"),b],"2026-01-01").manifest_sha256,x.manifest_sha256);});
