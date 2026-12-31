import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { db } from "@/db";
import { users, userProfiles } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { matchesPassword, passwordFields } from "./accountPasswords";
import { resolveGoogleAccount } from "./googleAccounts";
import { googleIdentity } from "./googleIdentity";

export const { handlers, signIn, signOut, auth } = NextAuth({
  trustHost: true,
  providers: [
    ...(process.env.AUTH_GOOGLE_ID?.trim() && process.env.AUTH_GOOGLE_SECRET?.trim()
      ? [Google({
        clientId: process.env.AUTH_GOOGLE_ID.trim(), clientSecret: process.env.AUTH_GOOGLE_SECRET.trim(),
        checks: ["pkce", "state", "nonce"],
      })] : []),
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (typeof credentials?.email !== "string" || typeof credentials.password !== "string" ||
            !credentials.password || credentials.password.length > 128) return null;
        const email = credentials.email.trim().toLowerCase();
        const [record] = await db.select({
          id: users.id, email: users.email, name: users.display_name, hash: users.password_hash,
          salt: users.password_salt, accountStatus: userProfiles.account_status,
        }).from(users).innerJoin(userProfiles, eq(userProfiles.user_id, users.id))
          .where(eq(users.email, email)).limit(1);
        if (!record || record.hash === null || record.salt === null || record.accountStatus !== "active") return null;
        if (!await matchesPassword(credentials.password, record.hash, record.salt)) return null;
        if (!record.hash.startsWith("scrypt:")) {
          await db.update(users).set(await passwordFields(credentials.password)).where(and(eq(users.id, record.id), eq(users.password_hash, record.hash)));
        }
        return { id: record.id, email: record.email, name: record.name };
      },
    }),
  ],
  callbacks: {
    async signIn({ account, profile, user }) {
      if (account?.provider !== "google") return account?.provider === "credentials";
      const identity = googleIdentity(profile, account.providerAccountId);
      if (!identity) return false;
      const local = await resolveGoogleAccount(identity);
      if (local === "notLinked") return "/login?error=OAuthAccountNotLinked";
      if (local === "denied") return false;
      // With JWT sessions, Auth.js passes this user on to the initial JWT callback.
      Object.assign(user, local);
      return true;
    },
    async jwt({ token, user, account }) {
      if (user) {
        token.id = user.id;
        token.email = user.email;
        token.loginIssuedAt = Date.now();
        if (account?.provider === "google") {
          token.google = true;
          token.googleSignedInAt = Date.now();
        }
      } else if (typeof token.id === "string") {
        const [current] = await db.select({ email: users.email, revokedAt: users.auth_revoked_at }).from(users)
          .innerJoin(userProfiles, eq(userProfiles.user_id, users.id))
          .where(and(eq(users.id, token.id), eq(userProfiles.account_status, "active"))).limit(1);
        if (!current || current.email !== token.email || (current.revokedAt && (typeof token.loginIssuedAt !== "number" || token.loginIssuedAt <= current.revokedAt.getTime()))) return null;
      }
      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string;
        if (token.google === true && typeof token.googleSignedInAt === "number") {
          session.googleSignedInAt = token.googleSignedInAt;
        }
        session.user.email = token.email as string;
      }
      return session;
    },
  },
  pages: { signIn: "/login", error: "/login" },
  session: { strategy: "jwt" },
});
