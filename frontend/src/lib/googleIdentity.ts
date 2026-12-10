import type { Profile } from "next-auth";

export function googleIdentity(profile: Profile | undefined, providerAccountId: string) {
  if (!profile || typeof profile.sub !== "string" || !profile.sub || profile.sub.length > 255 ||
      profile.sub !== providerAccountId || profile.email_verified !== true || typeof profile.email !== "string") {
    return null;
  }
  const email = profile.email.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return {
    subject: profile.sub,
    email,
    name: typeof profile.name === "string" ? profile.name.trim().slice(0, 150) || null : null,
    // Google controls delivery for Gmail and Google Workspace mailboxes.
    authoritativeEmail: email.endsWith("@gmail.com") || (typeof profile.hd === "string" && !!profile.hd.trim()),
  };
}
