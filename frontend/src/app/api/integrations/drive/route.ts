import { NextResponse } from "next/server";
import { requireAuth } from "@/app/api/auth-helpers";
import { errorToResponse } from "@/lib/http-error";

export async function GET() {
    try {
        await requireAuth();
        const clientId = process.env.AGD_DRIVE_CLIENT_ID;
        const appId = process.env.AGD_DRIVE_PROJECT_NUMBER;
        const developerKey = process.env.AGD_DRIVE_BROWSER_KEY;
        if (!clientId || !appId || !developerKey) return NextResponse.json({ configured:false });
        return NextResponse.json({configured:true, clientId, appId, developerKey},
            {headers:{"Cache-Control":"private, no-store"}});
    } catch (err) { return errorToResponse(err) ?? NextResponse.json({}, {status:503}); }
}
