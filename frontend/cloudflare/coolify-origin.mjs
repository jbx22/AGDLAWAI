const ORIGIN = "https://agd-origin.wasfai.com";
const PUBLIC_HOST = "agdlawai.com";

export default {
  async fetch(request, env) {
    const publicUrl = new URL(request.url);
    if (publicUrl.protocol === "http:") {
      publicUrl.protocol = "https:";
      publicUrl.host = PUBLIC_HOST;
      return Response.redirect(publicUrl.href, 308);
    }
    let path;
    try {
      path = decodeURIComponent(publicUrl.pathname).toLowerCase().replace(/\/+$/, "");
    } catch {
      return new Response(null, { status: 400 });
    }
    if (/\/(?:\.env(?:\.[^/]*)?|\.git|\.svn|wp-admin|wp-login\.php|xmlrpc\.php)(?:\/|$)/.test(path)) {
      return new Response(null, { status: 403, headers: { "cache-control": "no-store" } });
    }
    const ip = request.headers.get("cf-connecting-ip");
    if (request.method === "POST" && ip) {
      const limiter = path === "/api/auth/callback/credentials" ? env.LOGIN_LIMIT
        : path === "/api/auth/signup" || path === "/api/contact" ? env.FORM_LIMIT : null;
      if (limiter && !(await limiter.limit({ key: path + ":" + ip })).success) {
        return Response.json({ detail: "Too many requests. Please retry in one minute." }, {
          status: 429, headers: { "retry-after": "60", "cache-control": "no-store" },
        });
      }
    }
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
    responseHeaders.set("strict-transport-security", "max-age=2592000");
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
