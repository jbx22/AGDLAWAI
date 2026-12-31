import { NextRequest, NextResponse } from "next/server";
import { serverQueries } from "@/db";
import { passwordFields, validPassword } from "@/lib/accountPasswords";
import { requireAdminOrigin, adminIp, requireSuperAdmin, writeAdminLog } from "@/lib/admin";
import { errorToResponse } from "@/lib/http-error";

const ADMIN_ROLES = new Set(["user", "admin", "super_admin"]);
const STATUSES = new Set(["active", "suspended"]);

async function getTarget(userId: string) {
  const { data: user } = await serverQueries
    .from("users")
    .select("id, email, display_name")
    .eq("id", userId)
    .maybeSingle();
  if (!user) return null;

  const { data: profile } = await serverQueries
    .from("user_profiles")
    .select("user_id, role, account_status")
    .eq("user_id", userId)
    .maybeSingle();

  return {
    id: user.id,
    email: user.email ?? "",
    displayName: user.display_name,
    role: profile?.role ?? "user",
    accountStatus: profile?.account_status ?? "active",
  };
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    requireAdminOrigin(req);
    const actor = await requireSuperAdmin();
    const { userId } = await params;
    const target = await getTarget(userId);
    if (!target) {
      return NextResponse.json(
        { detail: "Admin account not found" },
        { status: 404 }
      );
    }
    if (target.accountStatus === "deletion_pending") return NextResponse.json({detail:"Account deletion request awaiting privacy review"}, {status:409});
    if (actor.userId === userId) {
      return NextResponse.json(
        {
          detail:
            "Super admins cannot demote or suspend themselves",
        },
        { status: 400 }
      );
    }

    const body = await req.json();
    const userUpdate: Record<string, unknown> = {};
    const profileUpdate: Record<string, unknown> = {};

    if ("displayName" in body) {
      const displayName = String(body.displayName ?? "").trim() || null;
      userUpdate.display_name = displayName;
      profileUpdate.display_name = displayName;
    }
    if ("role" in body) {
      const role = String(body.role ?? "user");
      if (!ADMIN_ROLES.has(role)) {
        return NextResponse.json({ detail: "Invalid role" }, { status: 400 });
      }
      profileUpdate.role = role;
    }
    if ("accountStatus" in body) {
      const status = String(body.accountStatus ?? "active");
      if (!STATUSES.has(status)) {
        return NextResponse.json(
          { detail: "Invalid account status" },
          { status: 400 }
        );
      }
      profileUpdate.account_status = status;
      profileUpdate.suspension_reason =
        status === "suspended"
          ? String(body.suspensionReason ?? "").trim() ||
            "Administrative suspension"
          : null;
    }
    if ("password" in body && String(body.password ?? "").length > 0) {
      const password = String(body.password);
      if (!validPassword(password)) {
        return NextResponse.json(
          {
            detail:
              "Temporary password must be 10–128 characters",
          },
          { status: 400 }
        );
      }
      Object.assign(userUpdate, await passwordFields(password));
    }

    if (Object.keys(userUpdate).length > 0) {
      await serverQueries
        .from("users")
        .update({ updated_at: new Date().toISOString(), ...userUpdate })
        .eq("id", userId);
    }
    if (Object.keys(profileUpdate).length > 0) {
      await serverQueries
        .from("user_profiles")
        .update({ updated_at: new Date().toISOString(), ...profileUpdate })
        .eq("user_id", userId);
    }

    await writeAdminLog({
      actor,
      action: "admin_account.updated",
      entityType: "user",
      entityId: userId,
      targetUserId: userId,
      metadata: {
        changed: Object.keys({ ...userUpdate, ...profileUpdate }).filter(
          (key) => key !== "password_changed"
        ),
      },
      ipAddress: adminIp(req.headers),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const response = errorToResponse(err);
    if (response) return response;
    console.error("PATCH /api/admin/accounts/[userId] error:", err);
    return NextResponse.json(
      { detail: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    requireAdminOrigin(req);
    const actor = await requireSuperAdmin();
    const { userId } = await params;
    const target = await getTarget(userId);
    if (!target) {
      return NextResponse.json(
        { detail: "Admin account not found" },
        { status: 404 }
      );
    }
    if (target.accountStatus === "deletion_pending") return NextResponse.json({detail:"Account deletion request awaiting privacy review"}, {status:409});
    if (actor.userId === userId) {
      return NextResponse.json(
        { detail: "Super admins cannot delete themselves" },
        { status: 400 }
      );
    }

    await writeAdminLog({
      actor,
      action: "admin_account.deleted",
      entityType: "user",
      entityId: userId,
      targetUserId: userId,
      metadata: {
        email: target.email,
        previousRole: target.role,
      },
      ipAddress: adminIp(req.headers),
    });

    const { error } = await serverQueries.from("user_profiles")
      .update({ account_status: "deleted", updated_at: new Date().toISOString() })
      .eq("user_id", userId);
    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (err) {
    const response = errorToResponse(err);
    if (response) return response;
    console.error("DELETE /api/admin/accounts/[userId] error:", err);
    return NextResponse.json(
      { detail: "Internal server error" },
      { status: 500 }
    );
  }
}
