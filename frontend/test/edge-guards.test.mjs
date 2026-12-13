import test from "node:test";
import assert from "node:assert/strict";
import worker from "../cloudflare/coolify-origin.mjs";

function request(path, method = "GET") {
  return new Request("https://agdlawai.com" + path, {
    method, headers: { "cf-connecting-ip": "192.0.2.1", "x-forwarded-for": "192.0.2.2" },
  });
}

test("redirect HTTP with query and reject scan paths before proxying", async t => {
  t.mock.method(globalThis, "fetch", () => assert.fail("unexpected upstream request"));
  const redirect = await worker.fetch(new Request("http://agdlawai.com/login?q=1"));
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get("location"), "https://agdlawai.com/login?q=1");
  for (const path of ["/admin/.env", "/%2Eenv.local", "/.git/config", "/wp-login.php"]) {
    assert.equal((await worker.fetch(request(path))).status, 403);
  }
});

test("separate form and login quotas use the Cloudflare address", async t => {
  t.mock.method(globalThis, "fetch", () => assert.fail("unexpected upstream request"));
  for (const [path, binding] of [["/api/auth/signup", "FORM_LIMIT"], ["/api/contact", "FORM_LIMIT"],
    ["/api/auth/callback/credentials", "LOGIN_LIMIT"]]) {
    const env = { [binding]: { limit({ key }) {
      assert.equal(key, path + ":192.0.2.1");
      return { success: false };
    } } };
    const res = await worker.fetch(request(path + "/?q=1", "POST"), env);
    assert.equal(res.status, 429);
    assert.equal(res.headers.get("retry-after"), "60");
  }
});

test("allowed submissions and normal traffic reach Coolify over HTTPS", async t => {
  t.mock.method(globalThis, "fetch", async url => {
    assert.equal(url.origin, "https://agd-origin.wasfai.com");
    return new Response("ok");
  });
  for (const path of ["/api/health", "/api/auth/session", "/api/auth/callback/google", "/login"]) {
    const res = await worker.fetch(request(path), {});
    assert.equal(res.headers.get("strict-transport-security"), "max-age=2592000");
    assert.equal(await res.text(), "ok");
  }
  const res = await worker.fetch(request("/api/contact", "POST"), {
    FORM_LIMIT: { limit: async () => ({ success: true }) },
  });
  assert.equal(res.status, 200);
});
