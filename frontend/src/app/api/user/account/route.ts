import { NextResponse } from "next/server";
import { requireAuth } from "@/app/api/auth-helpers";
import { confirmErasure, sendErasureCode, erasureStatus, validReceipt } from "@/lib/accountErasure";
import { requireAdminOrigin } from "@/lib/admin";
import { errorToResponse } from "@/lib/http-error";

export async function POST(req:Request) {
  try {
    requireAdminOrigin(req);
    const data = await req.json().catch(()=>null);
    if(data?.action==="status") {
      if(!validReceipt(data.receipt)) return NextResponse.json({detail:"Invalid receipt"},{status:400});
      const status=await erasureStatus(data.receipt);
      return NextResponse.json(status??{detail:"Request not found"},{status:status?200:404,headers:{"Cache-Control":"no-store"}});
    }
    const {userId,userEmail}=await requireAuth();
    if(data?.action==="send") return NextResponse.json({receipt:await sendErasureCode(userId,userEmail)},{headers:{"Cache-Control":"no-store"}});
    if(data?.action==="confirm" && data.confirm===true && typeof data.code==="string" && validReceipt(data.receipt)) {
       return NextResponse.json({status:await confirmErasure(userId,userEmail,data.code,data.receipt)},{status:202,headers:{"Cache-Control":"no-store"}});
    }
    return NextResponse.json({detail:"Verification and explicit confirmation required"},{status:400});
  } catch(error) {
    return errorToResponse(error)??NextResponse.json({detail:"Account deletion request unavailable"},{status:503});
  }
}
// Old clients cannot disable an account and label it erased.
export async function DELETE() {
  return NextResponse.json({detail:"Use the verified account deletion request at /account-deletion"},{status:405});
}
