import test from "node:test";
import assert from "node:assert/strict";
import { parseClauseRequest, ollamaEndpoint } from "../src/lib/clauseReview.ts";
const valid = { excerpt: "Synthetic clause", instruction: "Clarify", consent: true, provider: "included" };
test("clause revision requires bounded input and specific provider consent", () => {
    assert.ok(parseClauseRequest(valid));
    for (const invalid of [{consent:false}, {excerpt:""}, {instruction:"x".repeat(601)}, {provider:"unknown"}, {provider:"openrouter",model:"https://host"}]) {
        assert.equal(parseClauseRequest({...valid,...invalid}), null);
    }
    assert.equal(parseClauseRequest({...valid,provider:"openrouter",model:"vendor/model:free"}).model,"vendor/model:free");
    assert.equal(parseClauseRequest({...valid,provider:"ollama",model:"arbitrary"}).model,"");
});
test("local model endpoint uses the configured origin", () => {
    assert.equal(ollamaEndpoint("http://ollama:11434"),"http://ollama:11434/v1/chat/completions");
    for (const bad of [undefined,"file:///tmp","http://user:password@host","bad url"]) assert.equal(ollamaEndpoint(bad),null);
});
