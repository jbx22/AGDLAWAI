import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { db } from "@/db";
import { users, userProfiles } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { matchesPassword, passwordFields } from "./accountPasswords";

export const { handlers, signIn, signOut, auth } = NextAuth({
  trustHost: true,
  providers: [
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
        if (!record || record.accountStatus !== "active") return null;
        if (!await matchesPassword(credentials.password, record.hash, record.salt)) return null;
        if (!record.hash.startsWith("scrypt:")) {
          await db.update(users).set(await passwordFields(credentials.password)).where(and(eq(users.id, record.id), eq(users.password_hash, record.hash)));
        }
        return { id: record.id, email: record.email, name: record.name };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.email = user.email;
      }
      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string;
        session.user.email = token.email as string;
      }
      return session;
    },
  },
  pages: { signIn: "/login" },
  session: { strategy: "jwt" },
});
