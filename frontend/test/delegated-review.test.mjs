import test from "node:test";
import assert from "node:assert/strict";
import { scopedReview } from "../src/lib/delegatedReview.ts";
test("delegation only accepts a bounded task and existing document labels", () => {
    const docs = new Set(["doc-1","doc-2"]);
    const run = (documents,task="Review payment") => scopedReview({task,documents},docs);
    assert.deepEqual(run(["doc-1","doc-1"]).labels,["doc-1"]);
    for (const labels of [[],["other"],["doc-1","doc-1","doc-1","doc-2"],["__proto__"],[1]]) assert.equal(run(labels),null);
    assert.equal(run(["doc-2"],"x".repeat(1001)),null);
});
