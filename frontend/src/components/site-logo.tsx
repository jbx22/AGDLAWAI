import Link from "next/link";

interface SiteLogoProps {
    size?: "sm" | "md" | "lg" | "xl";
    className?: string;
    animate?: boolean;
    asLink?: boolean;
    href?: string;
}

export function SiteLogo({
    size = "md",
    className = "",
    animate = false,
    asLink = false,
    href = "/",
}: SiteLogoProps) {
    const markSize =
        size === "sm" ? 38 : size === "md" ? 54 : size === "lg" ? 76 : 104;
    const titleSize =
        size === "sm" ? "text-sm" : size === "md" ? "text-lg" : size === "lg" ? "text-2xl" : "text-4xl";
    const arabicSize =
        size === "sm" ? "text-[8px]" : size === "md" ? "text-[10px]" : size === "lg" ? "text-xs" : "text-sm";

    const logo = (
        <div className={`flex items-center gap-2 ${className}`}>
            <div className="relative flex-shrink-0 overflow-hidden rounded-md bg-white">
                <img
                    src="/agd-logo.svg"
                    alt="AGD LAW AI"
                    width={markSize}
                    height={markSize}
                    className="block object-contain"
                    style={{ width: markSize, height: markSize }}
                />
            </div>
            <div className={`flex flex-col ${animate ? "sidebar-fade-in" : ""}`}>
                <span dir="ltr" className={`font-bold tracking-tight leading-none ${titleSize}`}>
                    <span className="text-[#173f35]">AGD</span>
                    <span className="text-[#746039]"> LAW AI</span>
                </span>
                <span className={`text-[#746039] font-medium tracking-wider ${arabicSize}`}>
                    الذكاء القانوني للعقود
                </span>
            </div>
        </div>
    );

    if (asLink) {
        return (
            <Link href={href} className="cursor-pointer transition-opacity hover:opacity-80">
                {logo}
            </Link>
        );
    }

    return logo;
}
