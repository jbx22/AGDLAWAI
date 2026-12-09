export const saudiLegalSources = [
  {
    name: "نظام المعاملات المدنية",
    english: "Civil Transactions Law",
    href: "https://laws.boe.gov.sa/BoeLaws/Laws/LawDetails/655fdb42-8c96-422b-b8c4-b04f0095c94c/1",
    verifiedOn: "2026-12-09",
    terms: ["المعاملات المدنية", "العقد", "عقد", "التزامات", "فسخ", "contract", "civil transactions", "obligations"],
    references: [
      { article: "1", note: "تتناول المادة تطبيق النصوص النظامية في المسائل التي تتناولها." },
    ],
  },
  {
    name: "نظام الإثبات",
    english: "Law of Evidence",
    href: "https://laws.boe.gov.sa/BoeLaws/Laws/LawDetails/2716057c-c097-4bad-8e1e-ae1400c678d5/1",
    verifiedOn: "2026-12-09",
    terms: ["الاثبات", "اثبات", "الدليل الرقمي", "المحررات", "evidence", "digital evidence"],
    references: [
      { article: "1", note: "يحدد نطاق تطبيق النظام على المعاملات المدنية والتجارية." },
      { article: "53", note: "يعرّف الدليل الرقمي." },
    ],
  },
  {
    name: "نظام التعاملات الإلكترونية",
    english: "Electronic Transactions Law",
    href: "https://laws.boe.gov.sa/BoeLaws/Laws/LawDetails/6f509360-2c39-4358-ae2a-a9a700f2ed16/1",
    verifiedOn: "2026-12-09",
    terms: ["التعاملات الالكترونية", "توقيع", "التوقيع", "التصديق الرقمي", "electronic signature", "electronic transactions", "digital signature"],
    references: [
      { article: "5", note: "يتناول حجية التعاملات والسجلات والتوقيعات الإلكترونية المستوفية لشروط النظام." },
      { article: "14", note: "يحدد أثر التوقيع الإلكتروني وضوابطه والتحقق من صحته." },
    ],
  },
  {
    name: "نظام حماية البيانات الشخصية",
    english: "Personal Data Protection Law",
    href: "https://laws.boe.gov.sa/boelaws/laws/lawdetails/b7cfae89-828e-4994-b167-adaa00e37188/1",
    verifiedOn: "2026-12-09",
    terms: ["البيانات الشخصية", "الخصوصية", "خصوصية", "جهة التحكم", "حماية البيانات", "pdpl", "personal data", "privacy"],
    references: [
      { article: "2", note: "يحدد نطاق التطبيق والاستثناء المتعلق بالاستخدام الشخصي أو العائلي." },
      { article: "4", note: "يتناول حقوق صاحب البيانات الشخصية." },
      { article: "5", note: "يتناول الموافقة على المعالجة والرجوع عنها، مع مراعاة الاستثناءات النظامية." },
    ],
  },
] as const;

export function normalizeLegalQuery(query: string) {
  return query.toLowerCase().replace(/[أإآ]/g, "ا").replace(/[\u064B-\u065F\u0640]/g, "").trim();
}

export function searchSaudiLegalSources(query: string) {
  const normalized = normalizeLegalQuery(query);
  return saudiLegalSources.filter(source => !normalized ||
    normalizeLegalQuery(source.name).includes(normalized) ||
    source.english.toLowerCase().includes(normalized) ||
    source.terms.some(term => normalized.includes(term) || term.includes(normalized)));
}

export function saudiLegalContext(query: string | null | undefined) {
  if (!query?.trim()) return "";
  const matches = searchSaudiLegalSources(query);
  if (!matches.length) return "";
  return [
    "Saudi legal reference index maintained by AGD. These are source references and paraphrases, not quotations or an exhaustive corpus. Cite only the listed applicable article with its official URL. Flag any conclusion requiring the full text, latest amendment, implementing regulation, or a Saudi lawyer's review.",
    ...matches.map(source => [
      source.name + " (" + source.english + ")",
      "Official source: " + source.href,
      "Source checked: " + source.verifiedOn,
      ...source.references.map(reference => "Article " + reference.article + " — " + reference.note),
    ].join("\n")),
  ].join("\n\n");
}
