// Conservative source matching: normalize whitespace only, preserving legal wording and punctuation.
export type QuoteStatus = "verified" | "quote_only" | "unverified";
const normalized = (text: string) => text.normalize("NFC").replace(/\s+/g, " ").trim();
export function verifyDocumentQuote(source: string, quote: string, page: number | string, paginated: boolean): QuoteStatus {
  if (!source.trim() || !quote.trim() || quote.length > 2000) return "unverified";
  const fragments = quote.split("[[PAGE_BREAK]]").map(normalized);
  if (fragments.some(part=>part.length<8) || fragments.length>2) return "unverified";
  if (!paginated) return fragments.length===1 && normalized(source).includes(fragments[0]) ? "quote_only" : "unverified";
  const pages = new Map<number,string>();
  const matches = [...source.matchAll(/^\[Page (\d+)\]\n/gm)];
  for (let i=0;i<matches.length;i++) {
    const m=matches[i]; const start=m.index!+m[0].length;
    pages.set(Number(m[1]),normalized(source.slice(start,matches[i+1]?.index ?? source.length)));
  }
  const single = typeof page==="number" ? page : /^\d+$/.test(page) ? Number(page) : null;
  if (single !== null) return Number.isInteger(single) && single>0 && fragments.length===1 && pages.get(single)?.includes(fragments[0]) ? "verified" : "unverified";
  const range=String(page).match(/^(\d+)\s*-\s*(\d+)$/);
  if (!range || fragments.length!==2) return "unverified";
  const first=Number(range[1]),second=Number(range[2]);
  if (second!==first+1 || first<1) return "unverified";
  const a=pages.get(first), b=pages.get(second);
  return a?.endsWith(fragments[0]) && b?.startsWith(fragments[1]) ? "verified" : "unverified";
}
