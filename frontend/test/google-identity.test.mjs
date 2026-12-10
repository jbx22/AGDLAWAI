import assert from "node:assert/strict";
import test from "node:test";
import { googleIdentity } from "../src/lib/googleIdentity.ts";

const profile = { sub: "105423", email: " Person@Gmail.com ", email_verified: true, name: " Person " };

test("Google sign-in uses the verified subject and normalizes the email and name", () => {
  assert.deepEqual(googleIdentity(profile, profile.sub), {
    subject: "105423", email: "person@gmail.com", name: "Person", authoritativeEmail: true,
  });
});

test("rejects invalid subjects, unverified emails, and malformed email claims", () => {
  assert.equal(googleIdentity(undefined, profile.sub), null);
  assert.equal(googleIdentity(profile, "other-subject"), null);
  for (const claims of [{ sub: "" }, { email_verified: "true" }, { email_verified: false },
    { email: null }, { email: "person@@example.com" }, { email: "invalid address@example.com" }]) {
    assert.equal(googleIdentity({ ...profile, ...claims }, profile.sub), null);
  }
});

test("only a Google-controlled mailbox gains local email verification", () => {
  const external = { ...profile, email: "customer@example.com" };
  assert.equal(googleIdentity(external, profile.sub).authoritativeEmail, false);
  assert.equal(googleIdentity({ ...external, hd: "example.com" }, profile.sub).authoritativeEmail, true);
  assert.equal(googleIdentity({ ...external, hd: " " }, profile.sub).authoritativeEmail, false);
});
