/** Normalize a relative or same-origin Auth.js callback to a local path. */
export function accountReturnPath(value: string | null, origin: string): string | null {
    if (!value || !/^(?:\/(?!\/)|https?:\/\/)/i.test(value) || /[\\\u0000-\u001f]/.test(value)) return null;
    try {
        const url = new URL(value, origin);
        if (url.origin !== origin || url.username || url.password || url.pathname.startsWith("//")) return null;
        // Auth entry points and API responses cannot serve as a signed-in workspace.
        if (/^\/(?:api(?:\/|$)|(?:(?:en|ar)\/)?(?:login|signup)(?:\/|$))/i.test(url.pathname)) return null;
        return url.pathname + url.search + url.hash;
    } catch {
        return null;
    }
}
