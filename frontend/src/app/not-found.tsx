import Link from "next/link";

export default function NotFound() {
    return (
        <div className="min-h-screen bg-paper flex items-center justify-center px-4">
            <div className="text-center max-w-md">
                <img src="/agd-courthouse.png" alt="AGD Law AI" width="52" height="52" className="mx-auto mb-4" />
                <h1 className="text-3xl font-eb-garamond font-light text-gray-900 mb-3">
                    Page not found
                </h1>
                <p className="text-[0.9375rem] text-gray-500 leading-relaxed mb-8">
                    The page you&apos;re looking for doesn&apos;t exist or may
                    have been moved.
                </p>

                <Link
                    href="/"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium text-white bg-gray-900 hover:bg-gray-700 transition-colors"
                >
                    Go home
                </Link>
            </div>
        </div>
    );
}
