import assert from "node:assert/strict";
import test from "node:test";
import JSZip from "jszip";
import { createDocumentArchive } from "../src/lib/documentArchive.ts";

test("bulk download keeps each document's bytes when selected filenames collide", async () => {
    const names = ["عقد.pdf", "عقد.PDF", "عقد (2).pdf", "عقد.pdf"];
    const files = names.map((filename, index) => ({
        filename,
        bytes: new TextEncoder().encode("contract " + index).buffer,
    }));
    const archive = await JSZip.loadAsync(await createDocumentArchive(files));
    const entries = Object.keys(archive.files);
    assert.deepEqual(entries, ["عقد.pdf", "عقد (3).PDF", "عقد (2).pdf", "عقد (4).pdf"]);
    for (const [index, name] of entries.entries()) {
        assert.equal(await archive.file(name).async("string"), "contract " + index);
    }
});
