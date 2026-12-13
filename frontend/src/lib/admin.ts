/**
 * Admin helpers — PostgreSQL-backed.
 *
 * Replaces the old Drizzle admin utilities with direct PostgreSQL queries
 * using the service_role client from @/db.
 */

import { serverQueries } from "@/db";
import type { Session } from "next-auth";
import { auth } from "@/lib/auth";
import { jsonHttpError } from "@/lib/http-error";

export type AdminRole = "user" | "admin" | "super_admin";
export type AccountStatus = "active" | "suspended" | "deleted";

export interface AdminPrincipal {
  userId: string;
  email: string;
  role: AdminRole;
}

const SUPER_ADMIN_ENV = "SUPER_ADMIN_EMAILS";
const ADMIN_ENV = "ADMIN_EMAILS";

function parseEmails(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function envRoleForEmail(
  email: string | null | undefined
): AdminRole | null {
  const normalized = (email ?? "").toLowerCase();
  if (!normalized) return null;
  if (parseEmails(process.env[SUPER_ADMIN_ENV]).includes(normalized)) {
    return "super_admin";
  }
  if (parseEmails(process.env[ADMIN_ENV]).includes(normalized)) {
    return "admin";
  }
  return null;
}

export function isAdminRole(
  role: string | null | undefined
): role is "admin" | "super_admin" {
  return role === "admin" || role === "super_admin";
}

export async function getAdminPrincipal(currentSession?: Session): Promise<AdminPrincipal | null> {
  const session = currentSession ?? await auth();
  const userId = (session?.user?.id as string | undefined) ?? "";
  const email = ((session?.user?.email as string | undefined) ?? "").toLowerCase();
  if (!userId || !email) return null;

  const { data: profile, error: profileError } = await serverQueries
    .from("user_profiles")
    .select("role, account_status")
    .eq("user_id", userId)
    .maybeSingle();

  if (profileError) return null;

  if (profile?.account_status !== "active") {
    return null;
  }

  const { data: verified } = await serverQueries.from("users").select("email_verified_at").eq("id", userId).maybeSingle();
  const envRole = verified?.email_verified_at ? envRoleForEmail(email) : null;
  const profileRole = profile?.role as AdminRole | undefined;
  const role =
    envRole === "super_admin" || profileRole === "super_admin"
      ? "super_admin"
      : envRole === "admin" || profileRole === "admin"
        ? "admin"
        : "user";

  if (!isAdminRole(role)) return null;
  return { userId, email, role };
}

export function requireAdminOrigin(request: Request) {
  const expected = new URL(process.env.AUTH_URL || "https://agdlawai.com").origin;
  const site = request.headers.get("sec-fetch-site");
  if (request.headers.get("origin") !== expected || (site && site !== "same-origin")) {
    throw jsonHttpError("Same-origin admin request required", 403);
  }
}

export async function requireAdmin(): Promise<AdminPrincipal> {
  const principal = await getAdminPrincipal();
  if (!principal) {
    throw jsonHttpError("Admin access required", 403);
  }
  return principal;
}

export async function requireSuperAdmin(): Promise<AdminPrincipal> {
  const principal = await requireAdmin();
  if (principal.role !== "super_admin") {
    throw jsonHttpError("Super admin access required", 403);
  }
  return principal;
}

export async function ensureProfile(
  userId: string,
  defaults?: Record<string, unknown>
) {
  const { data: existing } = await serverQueries
    .from("user_profiles")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (existing) return;

  await serverQueries.from("user_profiles").insert({
    user_id: userId,
    tabular_model: "gpt-5.6-luna",
    ...defaults,
  });
}

export async function writeAdminLog(input: {
  actor: AdminPrincipal;
  action: string;
  entityType: string;
  entityId?: string | null;
  targetUserId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}) {
  await serverQueries.from("admin_audit_logs").insert({
    actor_user_id: input.actor.userId,
    actor_email: input.actor.email,
    action: input.action,
    entity_type: input.entityType,
    entity_id: input.entityId ?? null,
    target_user_id: input.targetUserId ?? null,
    metadata: input.metadata ?? {},
    ip_address: input.ipAddress ?? null,
  });
}

export async function getUsersByIds(userIds: string[]) {
  if (userIds.length === 0) return [];
  const { data } = await serverQueries
    .from("users")
    .select("id, email, display_name")
    .in("id", userIds);
  return data ?? [];
}

export function adminIp(headers: Headers): string | null {
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip")
  );
}

export function canChangeAdmin(
  actor: AdminPrincipal,
  target: { user_id: string; role: string }
) {
  if (actor.role !== "super_admin") return false;
  if (actor.userId === target.user_id && target.role === "super_admin")
    return false;
  return true;
}

export const activeAdminWhere = {
  role: ["admin", "super_admin"],
  account_status: "active",
};
