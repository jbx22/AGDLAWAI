// Loaded only by the disposable customer-workflow server.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const origin = "http://localhost:3411";
assert.equal(process.env.AUTH_URL, origin);
assert.equal(process.env.MOYASAR_SECRET_KEY, "fixture-only");
const invoices = new Map();
const original = globalThis.fetch;
globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.origin !== "https://api.moyasar.com") return original(input, init);
    const request = new Request(input, init);
    assert.equal(request.headers.get("authorization"), "Basic " + Buffer.from("fixture-only:").toString("base64"));
    if (request.method === "POST" && url.pathname === "/v1/invoices") {
        const body = await request.json();
        assert.equal(body.amount, 11000);
        assert.equal(body.currency, "SAR");
        assert.equal(body.callback_url, origin + "/api/billing/moyasar/callback");
        assert.equal(body.back_url, origin + "/en/subscription?plan=business");
        assert.equal(body.success_url, body.back_url + "&payment=pending");
        const id = randomUUID();
        const invoice = { ...body, id, url: "https://fixture.invalid/invoices/" + id, status: "paid" };
        invoices.set(id, invoice);
        return Response.json(invoice);
    }
    const invoice = invoices.get(url.pathname.split("/").pop());
    return invoice ? Response.json(invoice) : new Response(null, {status:404});
};
