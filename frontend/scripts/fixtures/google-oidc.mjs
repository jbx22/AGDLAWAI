import assert from "node:assert/strict";
import {createHash, randomBytes, randomUUID} from "node:crypto";
import {createServer} from "node:http";
import {generateKeyPair, SignJWT} from "jose";

const issuer = "https://accounts.google.com";
const authorizationEndpoint = issuer + "/o/oauth2/v2/auth";

export async function startGoogleFixture(appOrigin) {
    const clientId = "agd-oidc-fixture";
    const clientSecret = randomBytes(24).toString("hex");
    const callback = appOrigin + "/api/auth/callback/google";
    const {privateKey} = await generateKeyPair("RS256");
    const codes = new Map();
    const server = createServer(async (req, res) => {
        res.setHeader("Content-Type", "application/json");
        if (req.method === "GET" && req.url === "/discovery") {
            res.end(JSON.stringify({
                issuer, authorization_endpoint: authorizationEndpoint, token_endpoint: origin + "/token",
                userinfo_endpoint: origin + "/userinfo", code_challenge_methods_supported: ["S256"],
            }));
            return;
        }
        if (req.method !== "POST" || req.url !== "/token") {
            res.writeHead(404).end();
            return;
        }
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const body = new URLSearchParams(Buffer.concat(chunks).toString());
        const grant = codes.get(body.get("code"));
        codes.delete(body.get("code"));
        const challenge = createHash("sha256").update(body.get("code_verifier") ?? "").digest("base64url");
        const basic = Buffer.from(clientId + ":" + clientSecret).toString("base64");
        if (!grant || req.headers.authorization !== "Basic " + basic || body.get("redirect_uri") !== callback ||
            body.get("grant_type") !== "authorization_code" || grant.challenge !== challenge) {
            res.writeHead(400).end(JSON.stringify({error: "invalid_grant"}));
            return;
        }
        const idToken = await new SignJWT({...grant.claims, nonce: grant.nonce})
            .setProtectedHeader({alg: "RS256"}).setIssuer(issuer).setAudience(clientId)
            .setIssuedAt().setExpirationTime("5m").sign(privateKey);
        res.end(JSON.stringify({id_token: idToken, access_token: randomUUID(), token_type: "Bearer"}));
    });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const origin = "http://127.0.0.1:" + server.address().port;
    function authorize(url, claims) {
        const request = new URL(url);
        assert.equal(request.origin + request.pathname, authorizationEndpoint);
        const params = request.searchParams;
        assert.equal(params.get("client_id"), clientId);
        assert.equal(params.get("redirect_uri"), callback);
        assert.equal(params.get("response_type"), "code");
        assert.deepEqual(params.get("scope").split(" ").sort(), ["email", "openid", "profile"]);
        assert.equal(params.get("code_challenge_method"), "S256");
        for (const key of ["state", "nonce", "code_challenge"]) assert.ok(params.get(key), key);
        const code = randomUUID();
        codes.set(code, {claims, nonce: params.get("nonce"), challenge: params.get("code_challenge")});
        const redirect = new URL(callback);
        redirect.searchParams.set("code", code);
        redirect.searchParams.set("state", params.get("state"));
        return redirect.href;
    }
    return {clientId, clientSecret, origin, authorize, close: () => server.close()};
}

export async function exerciseGoogleAuth(browser, origin, fixture, sql, deliveredCodes) {
    const claims = {sub: randomUUID(), email: randomUUID() + "@example.invalid", email_verified: true,
        hd: "example.invalid", name: "Google Workflow Fixture"};
    const destination = "/projects?from=google";
    const firstPassword = randomUUID();
    async function visit(entry, identity, error, addPassword = false, tier = "Explorer", remaining = 2, checkPage) {
        const context = await browser.newContext();
        try {
            const page = await context.newPage();
            await page.route(authorizationEndpoint + "**", route => route.fulfill({
                status: 302, headers: {location: fixture.authorize(route.request().url(), identity)},
            }));
            await page.goto(origin + entry + "?callbackUrl=" + encodeURIComponent(destination));
            await page.getByRole("button", {name: /Google/i}).click();
            if (error) {
                await page.waitForURL(url => url.pathname === entry && url.searchParams.get("error") === error &&
                    url.searchParams.get("callbackUrl") === destination);
                await page.getByRole("alert").filter({hasText: /Google|البريد/}).first().waitFor();
                assert.ok(!(await (await context.request.get(origin + "/api/auth/session")).json())?.user);
                return;
            }
            await page.waitForURL(origin + destination);
            const session = await (await context.request.get(origin + "/api/auth/session")).json();
            assert.equal(session.user.email, identity.email);
            const profile = await context.request.get(origin + "/api/user/profile");
            assert.equal(profile.status(), 200);
            const account = await profile.json();
            assert.equal(account.tier, tier);
            assert.equal(account.creditsRemaining, remaining);
            if (addPassword) {
                await page.goto(origin + "/account/password");
                await page.locator("#first-password").fill(firstPassword);
                await page.locator("#confirm-password").fill(firstPassword);
                await page.getByRole("button", { name: "حفظ كلمة المرور" }).click();
                await page.getByText("تسجيل الدخول بكلمة المرور مفعّل.").waitFor();
                const second = await context.request.post(origin + "/api/user/first-password", {
                    headers: { Origin: origin }, data: { password: randomUUID() },
                });
                assert.equal(second.status(), 409);
            }
            if (checkPage) await checkPage(page, context, session.user.id, account);
            return session.user.id;
        } finally {
            await context.close();
        }
    }
    const id = await visit("/signup", claims);
    assert.equal(await visit("/en/login", claims), id);
    const [row] = await sql`select id, email_verified_at, password_hash from users where google_subject=${claims.sub}`;
    assert.equal(row.id, id);
    assert.ok(row.email_verified_at);
    assert.equal(row.password_hash, null);
    await visit("/login", {...claims, sub: randomUUID()}, "OAuthAccountNotLinked");
    const [passwordUser] = await sql`select email from users where password_hash is not null limit 1`;
    await visit("/login", {...claims, sub: randomUUID(), email: passwordUser.email}, "OAuthAccountNotLinked");
    await visit("/en/signup", {...claims, sub: randomUUID(), email_verified: false}, "AccessDenied");
    assert.equal(await visit("/login", claims, undefined, true), id);
    await sql`update user_profiles set tier='Free', message_credits_used=1 where user_id=${id}`;
    assert.equal(await visit("/login", claims, undefined, false, "Explorer", 1), id);
    await sql`update user_profiles set tier='Business' where user_id=${id}`;
    assert.equal(await visit("/login", claims, undefined, false, "Business", 9), id);
    const passwordContext = await browser.newContext();
    try {
        const page = await passwordContext.newPage();
        await page.goto(origin + "/login");
        await page.locator("#email").fill(claims.email);
        await page.locator("#password").fill(firstPassword);
        await page.locator('button[type="submit"]').click();
        await page.waitForURL(origin + "/assistant");
        assert.equal((await (await passwordContext.request.get(origin + "/api/auth/session")).json()).user.id, id);
        const denied = await passwordContext.request.post(origin + "/api/user/first-password", {
            headers: { Origin: origin }, data: { password: randomUUID() },
        });
        assert.equal(denied.status(), 401);
    } finally { await passwordContext.close(); }
    await sql`update user_profiles set account_status='suspended' where user_id=${id}`;
    await visit("/en/login", claims, "AccessDenied");
    const outside = {...claims, sub: randomUUID(), email: randomUUID() + "@example.invalid", hd: undefined};
    const profileRow = async userId => {
        const [profile] = await sql`select tier, message_credits_used, credits_reset_date, updated_at
            from user_profiles where user_id=${userId}`;
        return profile;
    };
    let before;
    const outsideId = await visit("/en/signup", outside, undefined, false, "Explorer", 2, async (page, context, userId, account) => {
        assert.equal(account.emailVerified, false);
        await sql`update user_profiles set message_credits_used=1 where user_id=${userId}`;
        before = await profileRow(userId);
        await page.goto(origin + "/en/subscription");
        const verification = page.locator("#explorer-trial");
        await verification.getByRole("heading", {name:"Verify your email"}).waitFor();
        await verification.getByRole("button", {name:"Send verification code"}).click();
        await verification.getByLabel("Six-digit email code").waitFor();
        assert.match(deliveredCodes.get(outside.email), /^\d{6}$/);
        assert.deepEqual(await profileRow(userId), before);
    });
    assert.equal(await visit("/en/login", outside, undefined, false, "Explorer", 1, async (page, context, userId, account) => {
        assert.equal(account.emailVerified, false);
        await page.goto(origin + "/en/subscription");
        const verification = page.locator("#explorer-trial");
        await verification.getByRole("button", {name:"Send verification code"}).click();
        await verification.getByRole("alert").filter({hasText:"Use the last code"}).waitFor();
        await verification.getByLabel("Six-digit email code").fill(deliveredCodes.get(outside.email));
        await verification.getByRole("button", {name:"Verify email",exact:true}).click();
        await verification.getByText("Your email is verified. Your plan and usage are unchanged.").waitFor();
        const profile = await (await context.request.get(origin + "/api/user/profile")).json();
        assert.equal(profile.emailVerified, true);
        assert.equal(profile.creditsRemaining, 1);
        assert.deepEqual(await profileRow(userId), before);
        await page.reload();
        await page.getByText("Your current plan: Explorer", {exact:false}).waitFor();
        assert.equal(await verification.count(), 0);
    }), outsideId);
    console.log("Passed Google sign-in and separate outside-mailbox verification with plan and usage unchanged.");
}
