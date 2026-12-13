import { NextRequest, NextResponse } from "next/server";
import { serverQueries } from "@/db";
import { createAccount } from "@/lib/accounts";
import { validPassword } from "@/lib/accountPasswords";
import { requireAdminOrigin, adminIp, requireSuperAdmin, writeAdminLog } from "@/lib/admin";
import { errorToResponse } from "@/lib/http-error";

const ADMIN_ROLES = new Set(["admin", "super_admin"]);

export async function GET() {
  try {
    await requireSuperAdmin();
    // Fetch all admin profiles
    const { data: profiles } = await serverQueries
      .from("user_profiles")
      .select("user_id, role, account_status, suspension_reason, updated_at")
      .in("role", ["admin", "super_admin"])
      .order("updated_at", { ascending: false });

    const userIds = (profiles ?? []).map((p) => p.user_id);
    const { data: userData } = userIds.length
      ? await serverQueries.from("users").select("id, email, display_name").in("id", userIds)
      : { data: [] as any[] };

    const usersById: Record<string, any> = {};
    for (const u of userData ?? []) {
      usersById[u.id] = u;
    }

    const rows = (profiles ?? []).map((p) => {
      const u = usersById[p.user_id] ?? {};
      return {
        id: p.user_id,
        email: u.email ?? "",
        displayName: u.display_name ?? null,
        role: p.role,
        accountStatus: p.account_status,
        suspensionReason: p.suspension_reason ?? null,
        createdAt: u.created_at ?? "",
        updatedAt: p.updated_at ?? "",
      };
    });

    return NextResponse.json(rows);
  } catch (err) {
    const response = errorToResponse(err);
    if (response) return response;
    console.error("GET /api/admin/accounts error:", err);
    return NextResponse.json({ detail: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    requireAdminOrigin(req);
    const actor = await requireSuperAdmin();
    const body = await req.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const displayName = String(body.displayName ?? "").trim() || null;
    const password = String(body.password ?? "");
    const role = String(body.role ?? "admin");

    if (!email || !email.includes("@")) {
      return NextResponse.json({ detail: "Valid email is required" }, { status: 400 });
    }
    if (!ADMIN_ROLES.has(role)) {
      return NextResponse.json({ detail: "Role must be admin or super_admin" }, { status: 400 });
    }
    if (!validPassword(password)) {
      return NextResponse.json(
        { detail: "Temporary password must be 10–128 characters" },
        { status: 400 }
      );
    }

    const user = await createAccount({ email, password, displayName, role });
    if (!user) return NextResponse.json({ detail: "Email already registered" }, { status: 409 });

    await writeAdminLog({
      actor,
      action: "admin_account.created",
      entityType: "user",
      entityId: user.id,
      targetUserId: user.id,
      metadata: { email, role },
      ipAddress: adminIp(req.headers),
    });

    return NextResponse.json(
      { id: user.id, email, role },
      { status: 201 }
    );
  } catch (err) {
    const response = errorToResponse(err);
    if (response) return response;
    console.error("POST /api/admin/accounts error:", err);
    return NextResponse.json({ detail: "Internal server error" }, { status: 500 });
  }
}
