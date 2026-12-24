import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { apiGet } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { BBCodeText } from '@/lib/bbcode';
import { Link, navigate } from '@/lib/router';
import type { SubmissionStatus, UserComplaintItem, UserReportItem } from '@/types/kzhip';

const STATUS_BADGE_CLASSES: Record<SubmissionStatus, string> = {
    new: 'bg-[#f0f0ed] text-[#555751]',
    reviewing: 'bg-[#f3f1eb] text-[#5f543d]',
    needs_clarification: 'bg-[#f3f1eb] text-[#5f543d]',
    transferred: 'bg-[#f0f0ed] text-[#555751]',
    in_progress: 'bg-[#ededeb] text-[#20211f]',
    approved: 'bg-[#eaeae6] text-[#20211f]',
    resolved: 'bg-[#e6e6e2] text-[#20211f]',
    rejected: 'bg-[#f3eded] text-[#6d4b47]',
    archived: 'bg-[#f0f0ed] text-[#777972]',
};

export default function MyReportsPage() {
    const { user, ready } = useAuth();
    const [loading, setLoading] = useState(true);
    const [complaints, setComplaints] = useState<UserComplaintItem[]>([]);
    const [reports, setReports] = useState<UserReportItem[]>([]);

    const loadMyReports = useCallback(async (silent = false) => {
        try {
            const data = await apiGet<{
                complaints?: UserComplaintItem[];
                reports: UserReportItem[];
            }>('/my-reports');
            setComplaints(data.complaints ?? []);
            setReports(data.reports ?? []);
        } catch {
            if (!silent) {
                toast.error('Не удалось загрузить ваши жалобы.');
            }
        } finally {
            if (!silent) {
                setLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        if (!ready) return;
        if (!user) {
            navigate('/login');
            return;
        }
        setLoading(true);
        void loadMyReports(false);

        const sync = () => {
            if (document.visibilityState === 'visible') {
                void loadMyReports(true);
            }
        };

        const interval = window.setInterval(sync, 15000);
        window.addEventListener('focus', sync);
        document.addEventListener('visibilitychange', sync);

        return () => {
            window.clearInterval(interval);
            window.removeEventListener('focus', sync);
            document.removeEventListener('visibilitychange', sync);
        };
    }, [ready, user, loadMyReports]);

    return (
        <div className="min-h-screen overflow-x-hidden bg-[#f7f6f3] text-[#20211f]">
            <header className="mx-auto flex h-14 w-[min(100%-24px,1440px)] items-center justify-between border-b border-[#e2e0da] sm:h-16 md:w-[min(100%-48px,1440px)]">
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

            <main className="mx-auto w-[min(100%-24px,960px)] py-6 sm:py-8">
                <h1 className="mb-5 text-[24px] font-semibold text-[#20211f] sm:text-[26px]">
                    Мои жалобы
                </h1>

                {loading ? (
                    <div className="rounded-[12px] border border-[#e2e0da] bg-white p-10 text-center text-[13px] text-[#777972]">
                        Загрузка жалоб...
                    </div>
                ) : (
                    <div className="space-y-8">
                        <section>
                            <h2 className="mb-3 text-[16px] font-semibold text-[#20211f]">
                                Созданные жалобы ({complaints.length})
                            </h2>

                            {complaints.length === 0 ? (
                                <div className="rounded-[12px] border border-[#e2e0da] bg-white p-6 text-center text-[13px] text-[#777972] shadow-[0_1px_2px_#20211f0a]">
                                    Вы пока не создавали жалоб через кнопку «Написать».
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {complaints.map((c) => (
                                        <div
                                            key={c.id}
                                            onClick={(e) => {
                                                const target =
                                                    e.target as HTMLElement;
                                                if (
                                                    target.closest('a, button')
                                                ) {
                                                    return;
                                                }
                                                navigate(`/?open=${c.id}`);
                                            }}
                                            className="cursor-pointer rounded-[12px] border border-[#e2e0da] bg-white p-4 shadow-[0_1px_2px_#20211f0a] transition-colors hover:border-[#cfcdc6]"
                                        >
                                            <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#777972]">
                                                <span className="rounded-[5px] border border-[#e2e0da] px-[7px] py-[2px] text-[11px] font-medium text-[#555751]">
                                                    №{c.id}
                                                </span>
                                                <span>{c.category_name}</span>
                                                <span>·</span>
                                                <span>
                                                    {c.is_anonymous
                                                        ? 'Анонимно'
                                                        : 'С именем'}
                                                </span>
                                                <span>·</span>
                                                <span>
                                                    {c.created_at_formatted}
                                                </span>
                                                <span
                                                    className={`ml-auto rounded-[5px] px-[7px] py-[3px] text-[11px] font-medium ${STATUS_BADGE_CLASSES[c.status]}`}
                                                >
                                                    {c.status_label}
                                                </span>
                                            </div>

                                            <h3 className="mt-2.5 text-[16px] font-semibold break-words text-[#20211f]">
                                                {c.title}
                                            </h3>

                                            <div className="mt-1 line-clamp-3 text-[13px] leading-5 break-words text-[#555751]">
                                                <BBCodeText text={c.content} />
                                            </div>

                                            {c.latest_official_reply && (
                                                <div className="mt-3 rounded-[8px] border border-[#e2e0da] bg-[#f7f6f3] p-3 text-[12px]">
                                                    <span className="mb-1 block text-[11px] font-semibold text-[#20211f]">
                                                        Последний официальный
                                                        ответ
                                                    </span>
                                                    <div className="line-clamp-3 break-words text-[#20211f]">
                                                        <BBCodeText
                                                            text={
                                                                c.latest_official_reply
                                                            }
                                                        />
                                                    </div>
                                                </div>
                                            )}

                                            <div className="mt-3 flex items-center justify-between border-t border-[#eeede9] pt-2.5 text-[12px] text-[#777972]">
                                                <span>
                                                    Комментариев:{' '}
                                                    {c.comments_count}
                                                </span>
                                                <Link
                                                    href={`/?open=${c.id}`}
                                                    className="font-medium text-[#20211f] underline underline-offset-2"
                                                >
                                                    Открыть →
                                                </Link>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>

                        <section>
                            <h2 className="mb-3 text-[16px] font-semibold text-[#20211f]">
                                Жалобы на нарушения ({reports.length})
                            </h2>

                            {reports.length === 0 ? (
                                <div className="rounded-[12px] border border-[#e2e0da] bg-white p-6 text-center text-[13px] text-[#777972] shadow-[0_1px_2px_#20211f0a]">
                                    Вы пока не отправляли жалоб на нарушения правил.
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
                                                        : r.status ===
                                                            'reviewed'
                                                          ? `Рассмотрено${r.reviewer_nickname ? ` (${r.reviewer_nickname})` : ''}`
                                                          : `Отклонено${r.reviewer_nickname ? ` (${r.reviewer_nickname})` : ''}`}
                                                </span>
                                            </div>

                                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[6px] bg-[#f7f6f3] px-3 py-2 text-[12px] text-[#555751]">
                                                <span className="break-words">
                                                    {r.target_preview}
                                                </span>
                                                {r.submission_id && (
                                                    <Link
                                                        href={`/?open=${r.submission_id}`}
                                                        className="font-medium text-[#20211f] underline underline-offset-2"
                                                    >
                                                        Перейти к обращению
                                                    </Link>
                                                )}
                                            </div>

                                            <p className="mt-2.5 text-[13px] leading-5 break-words text-[#20211f]">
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
                                                                {
                                                                    r.replied_at_formatted
                                                                }
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="whitespace-pre-line break-words text-[#20211f]">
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
                        </section>
                    </div>
                )}
            </main>
        </div>
    );
}
