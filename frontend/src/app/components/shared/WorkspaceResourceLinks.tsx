import Link from "next/link";

const groups = [
  { image: "sources", color: "bg-[#eef5ed]", links: [
    { id: "saudi-sources", ar: "بحث الأنظمة السعودية", en: "Search Saudi laws" },
  ] },
  { image: "deadline", color: "bg-[#f8f0e6]", links: [
    { id: "contract-deadline", ar: "تذكير بموعد عقد", en: "Create a deadline reminder" },
  ] },
  { image: "review", color: "bg-[#f1eff8]", links: [
    { id: "tam-pdf", ar: "أدوات PDF للعقود", en: "Contract PDF tools" },
    { id: "licensed-lawyer", ar: "البحث عن محامٍ", en: "Find a lawyer" },
    { id: "wg3-handoff", ar: "التوقيع الإلكتروني", en: "Sign a PDF" },
  ] },
];

export function WorkspaceResourceLinks({ english = false }: { english?: boolean }) {
  return <nav aria-label={english ? "Workspace resources" : "أدوات مساحة العمل"} dir={english ? "ltr" : "rtl"}>
    <h2 className="mb-2 text-base font-bold">{english ? "Legal resources and deadlines" : "المصادر القانونية ومواعيد العقود"}</h2>
    <ul className="grid gap-2 sm:grid-cols-3">
      {groups.map(({ image, color, links }) => <li key={image} className={`min-w-0 rounded-xl border border-[#d8e2da] ${color}`}>
        <Link href={"/legal-resources#" + links[0].id} className="flex min-h-14 items-center gap-3 rounded-xl p-2 text-sm font-semibold hover:underline focus-visible:outline-2">
          <img src={`/workspace-resources/${image}.webp`} width="76" height="48" alt="" className="h-12 w-[76px] shrink-0 rounded-md border border-black/10 bg-white object-cover" />
          <span>{english ? links[0].en : links[0].ar}</span>
        </Link>
        {links.length > 1 && <div className="flex flex-wrap gap-x-3 border-t border-black/10 px-3">
          {links.slice(1).map(link => <Link key={link.id} href={"/legal-resources#" + link.id}
            className="inline-flex min-h-11 items-center rounded text-xs font-semibold underline underline-offset-4">
            {english ? link.en : link.ar}
          </Link>)}
        </div>}
      </li>)}
    </ul>
  </nav>;
}
