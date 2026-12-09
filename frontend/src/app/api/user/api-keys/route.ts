import { NextResponse } from "next/server";
import { requireAuth } from "@/app/api/auth-helpers";
import { errorToResponse } from "@/lib/http-error";
import { getUserApiKeyStatus } from "@/lib/userApiKeys";

export async function GET() {
  try {
    const { userId } = await requireAuth();
    return NextResponse.json(await getUserApiKeyStatus(userId));
  } catch (err) {
    return errorToResponse(err) ?? NextResponse.json({ detail: "Could not load provider key status" }, { status: 500 });
  }
}
