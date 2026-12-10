export function recentGoogleSignIn(signedInAt?: number) {
  if (typeof signedInAt !== "number") return false;
  const elapsed = Date.now() - signedInAt;
  return elapsed >= 0 && elapsed < 10 * 60 * 1000;
}
