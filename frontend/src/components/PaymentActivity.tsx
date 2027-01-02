"use client"

import * as React from "react"

const labels = {
  paid: ["Confirmed", "مؤكد"], pending: ["Pending", "معلّق"],
  review: ["Needs review", "يتطلب المراجعة"], failed: ["Failed", "فشل"],
  refund: ["Refund", "استرداد"], payout: ["Payout", "صرف"],
  closed: ["Closed", "مغلق"], active: ["Active", "نشط"],
  other: ["Other", "أخرى"]
}
type State = keyof typeof labels
export type ActivityRow = {
  id: string
  ref?: string | null
  at?: string | number | Date | null
  minor: unknown
  state: State
  detail?: string
  settled?: string | null
}

const dates = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit" })
function day(value: ActivityRow["at"]) {
  if (!value) return ""
  const time = new Date(typeof value === "string" && /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d(\.\d+)?$/.test(value) ? value.replace(" ", "T")+"Z" : value)
  return Number.isFinite(time.getTime()) ? dates.format(time) : ""
}

export function sarMinor(value: unknown) {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value))
  return m ? Number(m[1] + (m[2] || "").padEnd(2, "0")) : null
}

function searchable(v: string) {
  return v.toLowerCase().replace(/[٠-٩۰-۹]/g, c => String(c.charCodeAt(0) % 16))
}

export function activityRows(rows: ActivityRow[], query: string, state: string, since: string) {
  const seen = new Set<string>()
  const term = searchable(query.trim())
  return rows.flatMap(r => {
    const date = day(r.at)
    if (!r.id || seen.has(r.id)) return []
    seen.add(r.id)
    if (date < since || (state && r.state !== state) || !searchable([r.ref, r.id, r.detail].join(" ")).includes(term)) return []
    const value = /^\d+$/.test(String(r.minor)) && Number.isSafeInteger(Number(r.minor)) ? Number(r.minor) : null
    return [{ ...r, date, value }]
  }).sort((a,b) => b.date.localeCompare(a.date))
}

function money(value: number | null) {
  return value === null || !Number.isSafeInteger(value) ? "—" : (value/100).toFixed(2)
}

export function activityCSV(rows: ReturnType<typeof activityRows>) {
  const quote = (s: string) => {
    const clean = s.replace(/[\u0000-\u001f\u007f]/g, " ")
    return '"' + (/^[\s\uFEFF]*[=+@-]/.test(clean) ? "'" : "") + clean.replace(/"/g,'""') + '"'
  }
  return ["date_riyadh,record,reference,state,amount_sar", ...rows.map(r =>
    [r.date, r.id, r.ref || "", r.state, money(r.value)].map(quote).join(",")
  )].join("\r\n")
}

export function PaymentActivity({ rows, ar, scope, outcomes = false }: {
  rows: ActivityRow[], ar: boolean, scope: string, outcomes?: boolean
}) {
  const [query, search] = React.useState("")
  const [state, filter] = React.useState("")
  const [since, start] = React.useState("")
  const w = (en:string,arabic:string) => ar ? arabic : en
  const name = (s:State) => labels[s][ar ? 1 : 0]
  const list = activityRows(rows,query,state,since)
  const buckets = Array.from(new Set(rows.map(r => r.state)))
  const daily = new Map<string,number>()
  for (const r of list) if (r.date) daily.set(r.date, (daily.get(r.date) || 0)+1)
  const peak = Math.max(1,...Array.from(daily.values()))
  const paid = list.filter(r=>r.state==="paid").length
  const resolved = paid + list.filter(r=>r.state==="failed").length
  const field = {border:"1px solid currentColor",borderRadius:8,padding:"7px 10px",maxWidth:"100%",minWidth:0,font:"inherit"}
  const line:React.CSSProperties = {display:"flex",flexWrap:"wrap",alignItems:"center",gap:10,marginBlock:10}
  const download = () => {
    const link = document.createElement("a")
    link.href = URL.createObjectURL(new Blob(["\uFEFF",activityCSV(list)],{type:"text/csv;charset=utf-8"}))
    link.download = "payment-activity.csv"
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
  return <details dir={ar?"rtl":"ltr"} style={{marginBlock:12,overflowWrap:"anywhere",fontSize:14}}>
    <summary style={{cursor:"pointer",fontWeight:600,paddingBlock:8}}>{w("Payment activity","حركة المدفوعات")} · {rows.length}</summary>
    <p>{scope} · SAR · {w("Riyadh","الرياض")}</p>
    <div style={line}>
      <input type="search" style={field} aria-label={w("Reference","المرجع")} placeholder={w("Find reference","بحث بالمرجع")} value={query} onChange={e=>search(e.target.value)}/>
      <select style={field} aria-label={w("Status","الحالة")} value={state} onChange={e=>filter(e.target.value)}>
        <option value="">{w("All statuses","كل الحالات")}</option>
        {buckets.map(k=><option key={k} value={k}>{name(k)}</option>)}
      </select>
      <label>{w("From","من")} <input style={field} type="date" value={since} onChange={e=>start(e.target.value)}/></label>
      <button type="button" style={field} disabled={!list.length} onClick={download}>{w("Export","تصدير")} CSV</button>
    </div>
    <div style={line} aria-live="polite">
      {!list.length && w("No matching records","لا توجد سجلات مطابقة")}
      {buckets.map(k=>{
        const group = list.filter(r=>r.state===k)
        const total = group.some(r=>r.value===null) ? null : group.reduce((a,r)=>a+(r.value??0),0)
        return group.length ? <div key={k} style={field}>{name(k)} ({group.length}) <strong><bdi>{money(total)}</bdi></strong></div> : null
      })}
      {outcomes && !state && <span>{w("Confirmed ÷ (confirmed + failed)","المؤكد ÷ (المؤكد + الفاشل)")} <bdi>{resolved ? (100*paid/resolved).toFixed(1)+"%" : "—"}</bdi></span>}
    </div>
    {daily.size>0 && <div>
      <strong>{w("Records per day · latest 7 active days","عدد السجلات يومياً · آخر ٧ أيام نشاط")}</strong>
      {Array.from(daily).slice(0,7).map(([d,n])=><div style={line} key={d}><bdi>{d}</bdi><progress aria-label={d} style={{width:"45%",accentColor:"currentColor"}} max={peak} value={n}/>{n}</div>)}
    </div>}
    <div style={{maxHeight:300,overflowY:"auto"}}>
      {list.map(r=><details key={r.id}>
        <summary style={{paddingBlock:8,cursor:"pointer"}}><bdi>{r.date||"—"} · {r.ref||r.id}</bdi> · {name(r.state)} · <bdi>{money(r.value)} SAR</bdi></summary>
        <p><bdi>{r.id}</bdi> · <bdi>{r.detail}</bdi>{day(r.settled) && <> · {w("Paid","تم الدفع")} <bdi>{day(r.settled)}</bdi></>}</p>
        {r.state==="review" && <p>{w("Verify against the original payment record before approval.","طابق العملية مع سجل الدفع الأصلي قبل الموافقة.")}</p>}
      </details>)}
    </div>
  </details>
}
