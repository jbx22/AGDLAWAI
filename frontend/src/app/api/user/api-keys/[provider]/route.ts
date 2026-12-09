import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/app/api/auth-helpers";
import { errorToResponse } from "@/lib/http-error";
import { hasEnvApiKey, normalizeApiKeyProvider, saveUserApiKey } from "@/lib/userApiKeys";

type RouteContext = { params: Promise<{ provider: string }> };

async function updateKey(req: NextRequest, { params }: RouteContext) {
  try {
    const { userId } = await requireAuth();
    const provider = normalizeApiKeyProvider((await params).provider);
    if (!provider) return NextResponse.json({ detail: "Invalid provider" }, { status: 400 });

    const body = req.method === "DELETE" ? { apiKey: null } : await req.json().catch(() => null);
    if (!body || (body.apiKey !== null && typeof body.apiKey !== "string")) {
      return NextResponse.json({ detail: "Invalid API key payload" }, { status: 400 });
    }
    const apiKey = body.apiKey?.trim() || null;
    await saveUserApiKey(userId, provider, apiKey);
    const source = apiKey ? "user" : hasEnvApiKey(provider) ? "env" : null;
    return NextResponse.json({ configured: source !== null, source });
  } catch (err) {
    return errorToResponse(err) ?? NextResponse.json({ detail: "Could not update provider key" }, { status: 500 });
  }
}

export const PUT = updateKey;
export const DELETE = updateKey;
