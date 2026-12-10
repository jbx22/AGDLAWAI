"use client";
import React, { createContext, useContext, useMemo, ReactNode } from "react";
import { signOut as nextAuthSignOut, useSession } from "next-auth/react";

interface User {
  id: string;
  email: string;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  authLoading: boolean;
  signOut: (locale?: "ar" | "en") => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { data: session, status } = useSession();
  const id = session?.user?.id;
  const email = session?.user?.email;
  const user = useMemo(() => id && email ? { id, email } : null, [id, email]);

  const signOutFn = async (locale: "ar" | "en" = "ar") => {
    await nextAuthSignOut({ redirectTo: locale === "en" ? "/en/login" : "/login" });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        authLoading: status === "loading",
        signOut: signOutFn,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
