import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { apiGet } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Link, navigate } from '@/lib/router';
import type { UserReportItem } from '@/types/kzhip';

export default function MyReportsPage() {
    const { user, ready } = useAuth();
    const [loading, setLoading] = useState(true);
    const [reports, setReports] = useState<UserReportItem[]>([]);

    useEffect(() => {
        if (!ready) return;
        if (!user) {
            navigate('/login');
            return;
        }
        let cancelled = false;
        setLoading(true);
        void apiGet<{ reports: UserReportItem[] }>('/my-reports')
            .then((data) => {
                if (!cancelled) {
                    setReports(data.reports);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    toast.error('Не удалось загрузить ваши жалобы.');
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [ready, user]);

    return (
        <div className="min-h-screen bg-[#f7f6f3] text-[#20211f]">
            <header className="mx-auto flex h-16 w-[min(100%-32px,1440px)] items-center justify-between border-b border-[#e2e0da] md:w-[min(100%-48px,1440px)]">
                <Link
                    href="/"
                    className="text-[13px] font-medium text-[#555751] hover:text-[#20211f]"
                >
                    ← Вернуться в КЖиП
                </Link>

                <div className="text-[13px] font-medium text-[#20211f]">
                    {user?.nickname}
                </div>
            </header>

            <main className="mx-auto w-[min(100%-32px,960px)] py-8">
                <h1 className="mb-5 text-[26px] font-semibold text-[#20211f]">
                    Мои жалобы
                </h1>

                {loading ? (
                    <div className="rounded-[12px] border border-[#e2e0da] bg-white p-10 text-center text-[13px] text-[#777972]">
                        Загрузка жалоб...
                    </div>
                ) : reports.length === 0 ? (
                    <div className="rounded-[12px] border border-[#e2e0da] bg-white p-8 text-center text-[13px] text-[#777972] shadow-[0_1px_2px_#20211f0a]">
                        Вы пока не отправляли жалоб на нарушения.
                    </div>
                ) : (
                    <div className="space-y-3">
                        {reports.map((r) => (
                            <div
                                key={r.id}
                                className="rounded-[12px] border border-[#e2e0da] bg-white p-4 shadow-[0_1px_2px_#20211f0a]"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#777972]">
                                    <span>
                                        Жалоба #{r.id} ·{' '}
                                        {r.created_at_formatted}
                                    </span>
                                    <span className="rounded-[5px] bg-[#f0efeb] px-2 py-0.5 text-[11px] font-medium text-[#20211f]">
                                        {r.status === 'open'
                                            ? 'Ожидает рассмотрения'
                                            : r.status === 'reviewed'
                                              ? `Рассмотрено${r.reviewer_nickname ? ` (${r.reviewer_nickname})` : ''}`
                                              : `Отклонено${r.reviewer_nickname ? ` (${r.reviewer_nickname})` : ''}`}
                                    </span>
                                </div>

                                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[6px] bg-[#f7f6f3] px-3 py-2 text-[12px] text-[#555751]">
                                    <span>Объект: {r.target_preview}</span>
                                    {r.submission_id && (
                                        <Link
                                            href={`/?open=${r.submission_id}`}
                                            className="font-medium text-[#20211f] underline underline-offset-2"
                                        >
                                            Перейти к обращению
                                        </Link>
                                    )}
                                </div>

                                <p className="mt-2.5 text-[13px] leading-5 text-[#20211f]">
                                    <span className="font-medium text-[#555751]">
                                        Причина:
                                    </span>{' '}
                                    {r.reason}
                                </p>

                                {r.admin_reply ? (
                                    <div className="mt-3 rounded-[8px] border border-[#e2e0da] bg-[#f7f6f3] p-3 text-[13px]">
                                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#777972]">
                                            <span className="font-semibold text-[#20211f]">
                                                Ответ администрации
                                                {r.replied_by_nickname
                                                    ? ` · ${r.replied_by_nickname}`
                                                    : ''}
                                            </span>
                                            {r.replied_at_formatted && (
                                                <span>
                                                    {r.replied_at_formatted}
                                                </span>
                                            )}
                                        </div>
                                        <p className="whitespace-pre-line text-[#20211f]">
                                            {r.admin_reply}
                                        </p>
                                    </div>
                                ) : (
                                    <p className="mt-2.5 text-[12px] text-[#777972]">
                                        Ответа пока нет.
                                    </p>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </main>
        </div>
    );
}
