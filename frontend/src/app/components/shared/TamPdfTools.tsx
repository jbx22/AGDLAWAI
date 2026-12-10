const tools = [
    { path: "compare-pdf", label: "مقارنة نسختين من العقد" },
    { path: "redact-pdf", label: "حجب المعلومات الحساسة" },
    { path: "merge", label: "دمج العقد ومرفقاته" },
];

export function TamPdfTools() {
    return (
        <>
            <p className="mt-2 text-sm text-gray-600">
                اختر أداة لفتحها في تبويب جديد، ثم اختر ملفاتك من جهازك. يمكنك إضافة النسخة الناتجة إلى مشروعك في AGD.
            </p>
            <ul className="mt-3 flex flex-wrap gap-2">
                {tools.map(({ path, label }) => (
                    <li key={path}>
                        <a href={`https://pdf.wasfai.com/tools/${path}/`}
                            target="_blank" rel="noopener noreferrer"
                            className="inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-medium underline hover:bg-gray-50">
                            {label}
                        </a>
                    </li>
                ))}
            </ul>
        </>
    );
}
