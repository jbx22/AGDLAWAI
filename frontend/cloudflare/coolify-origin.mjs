const ORIGIN = "https://agd-origin.wasfai.com";
const PUBLIC_HOST = "agdlawai.com";

export default {
  async fetch(request) {
    const publicUrl = new URL(request.url);
    const target = new URL(ORIGIN);
    target.pathname = publicUrl.pathname;
    target.search = publicUrl.search;

    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.set("x-forwarded-host", PUBLIC_HOST);
    headers.set("x-forwarded-proto", "https");
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body: request.body,
      redirect: "manual",
    }).catch(() => null);

    if (!upstream) {
      return new Response("AGD LAW AI is temporarily unavailable", {
        status: 503,
        headers: { "cache-control": "no-store" },
      });
    }

    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.set("x-agd-origin", "coolify");
    const location = responseHeaders.get("location");
    if (location) {
      const redirected = new URL(location, target);
      if (redirected.origin === ORIGIN) {
        redirected.protocol = "https:";
        redirected.host = PUBLIC_HOST;
        responseHeaders.set("location", redirected.toString());
      }
    }
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  },
};
