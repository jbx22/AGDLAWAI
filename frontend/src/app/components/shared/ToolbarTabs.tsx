import React from "react";

interface Tab<T extends string> {
    id: T;
    label: string;
}

interface Props<T extends string> {
    tabs: Tab<T>[];
    active: T;
    onChange: (id: T) => void;
    /** Optional content rendered on the right side of the toolbar */
    actions?: React.ReactNode;
}

export function ToolbarTabs<T extends string>({
    tabs,
    active,
    onChange,
    actions,
}: Props<T>) {
    return (
        <div className="flex min-h-10 shrink-0 flex-wrap items-center gap-x-5 gap-y-1 border-b border-gray-200 px-4 py-1 md:px-10">
            <div className="flex flex-auto flex-wrap items-center gap-x-5 gap-y-1">
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        onClick={() => onChange(tab.id)}
                        aria-pressed={active === tab.id}
                        className={`min-h-11 rounded-lg px-2 text-sm transition-colors ${
                            active === tab.id
                                ? "bg-secondary font-semibold text-forest"
                                : "font-normal text-gray-500 hover:text-gray-700"
                        }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>
            {actions && (
                <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>
            )}
        </div>
    );
}
