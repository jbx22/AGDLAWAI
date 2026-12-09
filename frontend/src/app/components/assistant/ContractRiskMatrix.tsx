"use client";
import { useState } from "react";
import { assessRisk, RISK_LEVELS } from "@/lib/contractRisk";
export function ContractRiskMatrix({ english = false }: { english?: boolean }) {
  const [rating,setRating] = useState<{l:number;i:number}|null>(null);
  const result = rating ? assessRisk(rating.l,rating.i) : null;
  const t=(ar:string,en:string)=>english?en:ar;
  return <details className="mb-4 rounded-xl border border-slate-200 bg-white p-4" dir={english?"ltr":"rtl"}>
    <summary className="cursor-pointer text-sm font-bold text-slate-800">{t("مصفوفة المخاطر التقديرية (5 × 5)","Contract risk screening matrix (5 × 5)")}</summary>
    <p className="mt-3 text-xs leading-6 text-slate-600">{t("الدرجة = الاحتمالية × الأثر × 4. اختر خلية لتجربة طريقة الحساب. هذا المثال يدوي وليس نتيجة تحليل عقد.","Score = likelihood × impact × 4. Select a cell to explore the calculation; this is a manual illustration, not an analyzed contract.")}</p>
    <table className="mt-3 w-full table-fixed border-separate border-spacing-1 text-center text-xs" dir="ltr">
      <caption className="pb-2">{t("الأثر (الأعمدة) / الاحتمالية (الصفوف)","Impact (columns) / likelihood (rows)")}</caption>
      <thead><tr><th scope="col">L / I</th>{[1,2,3,4,5].map(i=><th scope="col" key={i}>{i}</th>)}</tr></thead>
      <tbody>{[5,4,3,2,1].map(l=><tr key={l}><th scope="row">{l}</th>{[1,2,3,4,5].map(i=>{const r=assessRisk(l,i)!;return <td key={i}><button type="button" onClick={()=>setRating({l,i})} aria-pressed={rating?.l===l&&rating?.i===i} aria-label={t("درجة المخاطر","Risk score")+" "+r.score} style={{backgroundColor:r.level.color}} className="min-h-11 w-full rounded-md font-semibold text-slate-900 focus-visible:ring-2 focus-visible:ring-slate-800">{r.score}</button></td>})}</tr>)}</tbody>
    </table>
    <div className="mt-3 flex flex-wrap gap-3 text-xs">{RISK_LEVELS.map(level=><span key={level.name} className="flex items-center gap-1"><span className="h-3 w-3 rounded-full" style={{backgroundColor:level.color}}/>{english?level.en:level.ar}</span>)}</div>
    <p role="status" className="mt-3 text-sm font-medium">{result ? t("درجة المثال: ","Example score: ")+result.score+" / 100 — "+(english?result.level.en:result.level.ar):t("لم يتم التقييم — لا توجد درجة دون أدلة كافية.","Not assessed — no score without adequate evidence.")}</p>
    <p className="mt-2 text-xs text-slate-500">{t("الاحتمالية: 1 نادر إلى 5 مرجح جداً. الأثر: 1 طفيف إلى 5 حرج. ليست توقعاً إحصائياً أو رأياً قانونياً.","Likelihood: 1 remote to 5 very likely. Impact: 1 minor to 5 critical. This is not a statistical forecast or legal opinion.")}</p>
  </details>
}
