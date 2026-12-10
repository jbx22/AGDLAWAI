export const REVIEW_COMMAND = "/review-team ";
export const MAX_REVIEWERS = 2;
export function scopedReview(input: Record<string, unknown>, available: ReadonlySet<string>) {
    const task = input.task;
    const labels = input.documents;
    if (typeof task !== "string" || !task.trim() || task.length > 1000 || !Array.isArray(labels) ||
        !labels.length || labels.length > 3 || !labels.every(id => typeof id === "string" && available.has(id))) return null;
    return { task:task.trim(), labels:[...new Set(labels as string[])] };
}
