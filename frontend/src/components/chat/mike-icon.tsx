import type { CSSProperties } from "react";

export function BizLawIcon({ spin, done, error, size = 24, style }: {
    spin?: boolean;
    done?: boolean;
    error?: boolean;
    jbl?: boolean;
    size?: number;
    style?: CSSProperties;
}) {
    return (
        <span aria-hidden="true" className="relative inline-flex shrink-0 align-middle" style={{ width: size, height: size, ...style }}>
            <img src="/agd-courthouse.png" width={size} height={size} alt=""
                className={spin ? "motion-safe:animate-pulse" : undefined} />
            {(done || error) && <span className={`absolute -bottom-px -end-px size-2 rounded-full ring-1 ring-white ${error ? "bg-red-700" : "bg-green-700"}`} />}
        </span>
    );
}
