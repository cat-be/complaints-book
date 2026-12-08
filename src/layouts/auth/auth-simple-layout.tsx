import { Link } from '@/lib/router';
import type { AuthLayoutProps } from '@/types';

export default function AuthSimpleLayout({
    children,
    title,
    description,
}: AuthLayoutProps) {
    return (
        <div className="flex min-h-svh flex-col items-center justify-center bg-[#f7f6f3] p-4 text-[#20211f] sm:p-6">
            <div className="w-full max-w-[420px]">
                <div className="mb-4">
                    <Link
                        href="/"
                        className="inline-flex items-center gap-1.5 text-[13px] text-[#555751] transition-colors hover:text-[#20211f]"
                    >
                        ← Вернуться в КЖиП
                    </Link>
                </div>

                <div className="rounded-[12px] border border-[#e2e0da] bg-white p-6 shadow-[0_1px_2px_#20211f0a]">
                    <div className="mb-5 space-y-1">
                        <h1 className="font-serif text-[24px] leading-[30px] font-normal text-[#20211f]">
                            {title}
                        </h1>
                        {description && (
                            <p className="text-[13px] leading-5 text-[#777972]">
                                {description}
                            </p>
                        )}
                    </div>

                    {children}
                </div>
            </div>
        </div>
    );
}
