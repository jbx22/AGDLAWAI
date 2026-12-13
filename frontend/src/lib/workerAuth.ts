import { createHash, timingSafeEqual } from "node:crypto";

export function authorizedWorker(req: Request) {
    const secret = process.env.AGD_REVIEW_WORKER_SECRET;
    if (!secret || secret.length < 32) return false;
    const digest = (s: string) => createHash("sha256").update(s).digest();
    return timingSafeEqual(digest(req.headers.get("authorization") ?? ""), digest("Bearer " + secret));
}
