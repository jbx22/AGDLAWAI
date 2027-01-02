import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const digest=(s:string)=>createHash("sha256").update(s).digest("hex");
export function bankSettings(){
  try {
    if(process.env.AGD_BANK_DISABLED==="true")return null;
    const {site,iban,beneficiary}=JSON.parse(readFileSync("/run/agd-bank/recipient.json","utf8"));
    if(site!=="agdlawai.com" || typeof beneficiary!=="string" || !beneficiary.trim() || beneficiary.length>120 ||
       typeof iban!=="string"||!/^SA\d{2}80\d{18}$/.test(iban)||BigInt(iban.slice(4)+"2810"+iban.slice(2,4))%BigInt(97)!==BigInt(1))return null;
    return {iban,beneficiary};
  } catch {return null}
}
export async function posted(ref:string,amount:number,iban:string,email:string,created:number){
  if(!/^AG[A-F0-9]{24}$/.test(ref)||!Number.isSafeInteger(amount)||amount<=0||!email||!Number.isFinite(created))return null;
  const proof=digest([ref,amount,iban,"SAR"].join("|"));
  const response=await fetch("https://wg3.wasfai.com/api/allocation-check",{
    method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000),
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({ref,proof,payer:digest(ref+"|"+email.trim().toLowerCase())})
  });
  if(!response.ok)throw Error("Check unavailable");
  const row=await response.json();
  const at=Date.parse(row.posted);
  return row.proof===proof&&at>=Math.floor(created/1000)*1000&&at<=Date.now()&&at<created+86400000?row.posted as string:null;
}
