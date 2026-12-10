// Loaded only by the disposable workflow server. Production uses Google's discovery document.
const fixture = new URL(process.env.AGD_TEST_GOOGLE_ORIGIN);
if (fixture.hostname !== "127.0.0.1" || process.env.AUTH_URL !== "http://localhost:3411") {
    throw new Error("Google test discovery requires the disposable loopback server");
}
const originalFetch = globalThis.fetch;
globalThis.fetch = (input, options) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url === "https://accounts.google.com/.well-known/openid-configuration") {
        return originalFetch(fixture.origin + "/discovery");
    }
    return originalFetch(input, options);
};
