import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { apiGet, apiJson, ApiRequestError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Link, navigate, useLocation } from '@/lib/router';
import type { UserRole } from '@/types';
import type { StatusOption, SubmissionStatus } from '@/types/kzhip';

type AdminSubmission = {
    id: number;
    type: string;
    type_label: string;
    status: SubmissionStatus;
    status_label: string;
    title: string;
    category_name: string;
    author_display: string;
    discussion_open: boolean;
    comments_count: number;
    created_at_formatted: string;
};

type AdminReport = {
    id: number;
    reportable_type: 'submission' | 'comment';
    reportable_id: number;
    submission_id: number | null;
    target_preview: string;
    reporter_nickname: string;
    reason: string;
    status: 'open' | 'reviewed' | 'dismissed';
    is_new?: boolean;
    reviewer_nickname: string | null;
    admin_reply?: string | null;
    replied_by_nickname?: string | null;
    replied_at_formatted?: string | null;
    created_at_formatted: string;
};

type AdminLog = {
    id: number;
    actor_nickname: string;
    summary: string;
    reason: string | null;
    created_at_formatted: string;
};

type AdminCategory = {
    id: number;
    name: string;
    slug: string;
    description: string | null;
    sort_order: number;
    is_active: boolean;
    submissions_count: number;
};

type AdminUser = {
    id: number;
    nickname: string;
    character_id: string;
    role: UserRole;
    can_create_submissions: boolean;
    can_comment: boolean;
    is_muted: boolean;
    muted_until_formatted: string | null;
    mute_reason: string | null;
    submissions_count: number;
    comments_count: number;
    created_at_formatted: string;
};

type AdminDataResponse = {
    submissions: AdminSubmission[];
    reports: AdminReport[];
    logs: AdminLog[];
    categories: AdminCategory[];
    users: AdminUser[];
    statusOptions: StatusOption[];
};

type TabKey = 'submissions' | 'reports' | 'categories' | 'users' | 'logs';

export default function AdminIndex() {
    const { user, ready } = useAuth();
    const location = useLocation();
    const isAdmin = user?.role === 'admin';
    const isModerator = user?.role === 'admin' || user?.role === 'coauthor';

    const requestedTab = useMemo(() => {
        const t = new URLSearchParams(location.search).get('tab');
        if (
            t === 'submissions' ||
            t === 'reports' ||
            t === 'categories' ||
            t === 'users' ||
            t === 'logs'
        ) {
            return t;
        }
        return null;
    }, [location.search]);

    const [loading, setLoading] = useState(true);
    const [tab, setTab] = useState<TabKey>(requestedTab ?? 'submissions');
    const [submissions, setSubmissions] = useState<AdminSubmission[]>([]);
    const [reports, setReports] = useState<AdminReport[]>([]);
    const [logs, setLogs] = useState<AdminLog[]>([]);
    const [categories, setCategories] = useState<AdminCategory[]>([]);
    const [users, setUsers] = useState<AdminUser[]>([]);
    const [statusOptions, setStatusOptions] = useState<StatusOption[]>([]);
    const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});

    useEffect(() => {
        if (requestedTab) {
            setTab(requestedTab);
        }
    }, [requestedTab]);

    useEffect(() => {
        if (!ready) return;
        if (!isModerator) {
            toast.error('Доступ разрешён только модераторам и администраторам.');
            navigate('/');
            return;
        }
        let cancelled = false;
        const loadAdmin = (silent = false) => {
            if (!silent) setLoading(true);
            void apiGet<AdminDataResponse>('/admin')
                .then((data) => {
                    if (cancelled) return;
                    setSubmissions(data.submissions);
                    setReports(data.reports);
                    setLogs(data.logs);
                    setCategories(data.categories);
                    setUsers(data.users);
                    setStatusOptions(data.statusOptions);
                })
                .catch(() => {
                    if (!cancelled && !silent) {
                        toast.error('Не удалось загрузить панель управления.');
                    }
                })
                .finally(() => {
                    if (!cancelled && !silent) setLoading(false);
                });
        };

        loadAdmin(false);

        const sync = () => {
            if (document.visibilityState === 'visible') {
                loadAdmin(true);
            }
        };

        const interval = window.setInterval(sync, 12000);
        window.addEventListener('focus', sync);
        document.addEventListener('visibilitychange', sync);

        return () => {
            cancelled = true;
            window.clearInterval(interval);
            window.removeEventListener('focus', sync);
            document.removeEventListener('visibilitychange', sync);
        };
    }, [ready, isModerator]);

    const newReportsCount = useMemo(
        () => reports.filter((r) => r.is_new).length,
        [reports],
    );

    useEffect(() => {
        if (loading || tab !== 'reports' || newReportsCount === 0) {
            return;
        }
        setReports((prev) => prev.map((r) => ({ ...r, is_new: false })));
        void apiJson('/admin/reports/mark-seen', 'POST').catch(() => {});
    }, [loading, tab, newReportsCount]);

    const [statusFilter, setStatusFilter] = useState('all');
    const [statusDrafts, setStatusDrafts] = useState<
        Record<number, { status: SubmissionStatus; reason: string }>
    >({});

    const [newCatName, setNewCatName] = useState('');
    const [newCatDesc, setNewCatDesc] = useState('');
    const [newCatOrder, setNewCatOrder] = useState('10');

    const [editingCatId, setEditingCatId] = useState<number | null>(null);
    const [catNameDraft, setCatNameDraft] = useState('');
    const [catDescDraft, setCatDescDraft] = useState('');
    const [catOrderDraft, setCatOrderDraft] = useState('0');

    const [userSearch, setUserSearch] = useState('');
    const [editingUserId, setEditingUserId] = useState<number | null>(null);
    const [userNicknameDraft, setUserNicknameDraft] = useState('');
    const [userRoleDraft, setUserRoleDraft] = useState<UserRole>('user');

    const [restrictUserId, setRestrictUserId] = useState<number | null>(null);
    const [canSubmitDraft, setCanSubmitDraft] = useState(true);
    const [canCommentDraft, setCanCommentDraft] = useState(true);
    const [muteHoursDraft, setMuteHoursDraft] = useState('0');
    const [muteReasonDraft, setMuteReasonDraft] = useState('');

    const [tempPasswordInfo, setTempPasswordInfo] = useState<{
        nickname: string;
        password: string;
    } | null>(null);

    const prependLog = (log?: AdminLog) => {
        if (!log) return;
        setLogs((prev) => [log, ...prev]);
    };

    const filteredSubmissions = useMemo(() => {
        if (statusFilter === 'all') return submissions;
        return submissions.filter((s) => s.status === statusFilter);
    }, [submissions, statusFilter]);

    const filteredUsers = useMemo(() => {
        const q = userSearch.trim().toLowerCase();
        if (!q) return users;
        return users.filter(
            (u) =>
                u.nickname.toLowerCase().includes(q) ||
                u.character_id.toLowerCase().includes(q),
        );
    }, [users, userSearch]);

    const handleSaveStatus = async (sub: AdminSubmission) => {
        const draft = statusDrafts[sub.id] ?? {
            status: sub.status,
            reason: '',
        };

        try {
            const res = await apiJson<{
                message: string;
                status: SubmissionStatus;
                status_label: string;
                log?: AdminLog;
            }>(`/admin/submissions/${sub.id}/status`, 'PATCH', {
                status: draft.status,
                reason: draft.reason,
            });

            setSubmissions((prev) =>
                prev.map((item) =>
                    item.id === sub.id
                        ? {
                              ...item,
                              status: res.status,
                              status_label: res.status_label,
                          }
                        : item,
                ),
            );
            setStatusDrafts((prev) => ({
                ...prev,
                [sub.id]: { status: res.status, reason: '' },
            }));
            prependLog(res.log);
            toast.success(res.message);
        } catch (err) {
            toast.error(
                err instanceof ApiRequestError
                    ? err.message
                    : 'Не удалось обновить статус.',
            );
        }
    };

    const handleToggleDiscussion = async (sub: AdminSubmission) => {
        try {
            const res = await apiJson<{
                message: string;
                discussion_open: boolean;
                log?: AdminLog;
            }>(`/admin/submissions/${sub.id}/discussion`, 'PATCH');

            setSubmissions((prev) =>
                prev.map((item) =>
                    item.id === sub.id
                        ? { ...item, discussion_open: res.discussion_open }
                        : item,
                ),
            );
            prependLog(res.log);
            toast.success(res.message);
        } catch (err) {
            toast.error(
                err instanceof ApiRequestError
                    ? err.message
                    : 'Ошибка изменения обсуждения.',
            );
        }
    };

    const handleUpdateReport = async (
        report: AdminReport,
        status: 'reviewed' | 'dismissed',
    ) => {
        const reply = (replyDrafts[report.id] ?? '').trim();
        try {
            const res = await apiJson<{
                message: string;
                status: 'reviewed' | 'dismissed';
                reviewer_nickname: string;
                admin_reply?: string | null;
                replied_by_nickname?: string | null;
                replied_at_formatted?: string | null;
                log?: AdminLog;
            }>(`/admin/reports/${report.id}`, 'PATCH', {
                status,
                reply: reply || undefined,
            });

            setReports((prev) =>
                prev.map((item) =>
                    item.id === report.id
                        ? {
                              ...item,
                              status: res.status,
                              is_new: false,
                              reviewer_nickname: res.reviewer_nickname,
                              admin_reply:
                                  res.admin_reply !== undefined
                                      ? res.admin_reply
                                      : item.admin_reply,
                              replied_by_nickname:
                                  res.replied_by_nickname ??
                                  item.replied_by_nickname,
                              replied_at_formatted:
                                  res.replied_at_formatted ??
                                  item.replied_at_formatted,
                          }
                        : item,
                ),
            );
            if (reply) {
                setReplyDrafts((prev) => ({ ...prev, [report.id]: '' }));
            }
            prependLog(res.log);
            toast.success(res.message);
        } catch (err) {
            toast.error(
                err instanceof ApiRequestError
                    ? err.message
                    : 'Ошибка обновления жалобы.',
            );
        }
    };

    const handleReplyReport = async (report: AdminReport) => {
        const reply = (replyDrafts[report.id] ?? '').trim();
        if (reply.length < 2) {
            toast.error('Введите ответ (минимум 2 символа).');
            return;
        }

        try {
            const res = await apiJson<{
                message: string;
                admin_reply: string;
                replied_by_nickname: string;
                replied_at_formatted: string;
                status: 'open' | 'reviewed' | 'dismissed';
                reviewer_nickname: string | null;
                log?: AdminLog;
            }>(`/admin/reports/${report.id}/reply`, 'POST', { reply });

            setReports((prev) =>
                prev.map((item) =>
                    item.id === report.id
                        ? {
                              ...item,
                              is_new: false,
                              admin_reply: res.admin_reply,
                              replied_by_nickname: res.replied_by_nickname,
                              replied_at_formatted: res.replied_at_formatted,
                              status: res.status,
                              reviewer_nickname: res.reviewer_nickname,
                          }
                        : item,
                ),
            );
            setReplyDrafts((prev) => ({ ...prev, [report.id]: '' }));
            prependLog(res.log);
            toast.success(res.message);
        } catch (err) {
            toast.error(
                err instanceof ApiRequestError
                    ? err.message
                    : 'Не удалось отправить ответ.',
            );
        }
    };

    const handleCreateCategory = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const res = await apiJson<{
                message: string;
                category: AdminCategory;
                log?: AdminLog;
            }>('/admin/categories', 'POST', {
                name: newCatName,
                description: newCatDesc,
                sort_order: Number(newCatOrder) || 0,
            });
            setCategories((prev) =>
                [...prev, res.category].sort(
                    (a, b) => a.sort_order - b.sort_order,
                ),
            );
            setNewCatName('');
            setNewCatDesc('');
            prependLog(res.log);
            toast.success(res.message);
        } catch (err) {
            toast.error(
                err instanceof ApiRequestError
                    ? err.message
                    : 'Не удалось создать сферу.',
            );
        }
    };

    const handleSaveCategory = async (cat: AdminCategory) => {
        try {
            const res = await apiJson<{
                message: string;
                category: AdminCategory;
                log?: AdminLog;
            }>(`/admin/categories/${cat.id}`, 'PATCH', {
                name: catNameDraft,
                description: catDescDraft,
                sort_order: Number(catOrderDraft) || 0,
                is_active: cat.is_active,
            });
            setCategories((prev) =>
                prev
                    .map((item) =>
                        item.id === cat.id
                            ? { ...item, ...res.category }
                            : item,
                    )
                    .sort((a, b) => a.sort_order - b.sort_order),
            );
            setEditingCatId(null);
            prependLog(res.log);
            toast.success(res.message);
        } catch (err) {
            toast.error(
                err instanceof ApiRequestError
                    ? err.message
                    : 'Ошибка обновления сферы.',
            );
        }
    };

    const handleToggleCategory = async (cat: AdminCategory) => {
        try {
            const res = await apiJson<{
                message: string;
                category: AdminCategory;
                log?: AdminLog;
            }>(`/admin/categories/${cat.id}`, 'PATCH', {
                name: cat.name,
                description: cat.description,
                sort_order: cat.sort_order,
                is_active: !cat.is_active,
            });
            setCategories((prev) =>
                prev.map((item) =>
                    item.id === cat.id
                        ? { ...item, ...res.category }
                        : item,
                ),
            );
            prependLog(res.log);
            toast.success(res.message);
        } catch (err) {
            toast.error(
                err instanceof ApiRequestError
                    ? err.message
                    : 'Ошибка обновления сферы.',
            );
        }
    };

    const handleSaveUser = async (userId: number) => {
        try {
            const res = await apiJson<{
                message: string;
                user: { id: number; nickname: string; role: UserRole };
                log?: AdminLog;
            }>(`/admin/users/${userId}`, 'PATCH', {
                nickname: userNicknameDraft,
                role: userRoleDraft,
            });
            setUsers((prev) =>
                prev.map((u) => (u.id === userId ? { ...u, ...res.user } : u)),
            );
            setEditingUserId(null);
            prependLog(res.log);
            toast.success(res.message);
        } catch (err) {
            toast.error(
                err instanceof ApiRequestError
                    ? err.message
                    : 'Не удалось обновить пользователя.',
            );
        }
    };

    const handleSaveRestrictions = async (userId: number) => {
        try {
            const res = await apiJson<{
                message: string;
                user: {
                    id: number;
                    can_create_submissions: boolean;
                    can_comment: boolean;
                    is_muted: boolean;
                    muted_until_formatted: string | null;
                    mute_reason: string | null;
                };
                log?: AdminLog;
            }>(`/admin/users/${userId}/restrictions`, 'PATCH', {
                can_create_submissions: canSubmitDraft,
                can_comment: canCommentDraft,
                mute_hours: Number(muteHoursDraft) || 0,
                mute_reason: muteReasonDraft,
            });
            setUsers((prev) =>
                prev.map((u) => (u.id === userId ? { ...u, ...res.user } : u)),
            );
            setRestrictUserId(null);
            prependLog(res.log);
            toast.success(res.message);
        } catch (err) {
            toast.error(
                err instanceof ApiRequestError
                    ? err.message
                    : 'Ошибка обновления ограничений.',
            );
        }
    };

    const handleResetPassword = async (u: AdminUser) => {
        if (
            !window.confirm(
                `Сбросить пароль пользователя ${u.nickname} и создать временный пароль?`,
            )
        ) {
            return;
        }

        try {
            const res = await apiJson<{
                message: string;
                temporary_password: string;
                log?: AdminLog;
            }>(`/admin/users/${u.id}/reset-password`, 'POST');
            setTempPasswordInfo({
                nickname: u.nickname,
                password: res.temporary_password,
            });
            prependLog(res.log);
            toast.success(res.message);
        } catch (err) {
            toast.error(
                err instanceof ApiRequestError
                    ? err.message
                    : 'Не удалось сбросить пароль.',
            );
        }
    };

    const handleDeleteUser = async (u: AdminUser) => {
        if (
            !window.confirm(
                `Удалить аккаунт ${u.nickname} (ID: ${u.character_id})? Это действие необратимо.`,
            )
        ) {
            return;
        }

        try {
            const res = await apiJson<{ message: string; log?: AdminLog }>(
                `/admin/users/${u.id}`,
                'DELETE',
            );
            setUsers((prev) => prev.filter((item) => item.id !== u.id));
            prependLog(res.log);
            toast.success(res.message);
        } catch (err) {
            toast.error(
                err instanceof ApiRequestError
                    ? err.message
                    : 'Не удалось удалить аккаунт.',
            );
        }
    };

    const tabs: Array<{ key: TabKey; label: string }> = [
        { key: 'submissions', label: `Обращения (${submissions.length})` },
        {
            key: 'reports',
            label:
                newReportsCount > 0
                    ? `Жалобы на нарушения (${newReportsCount} новых)`
                    : 'Жалобы на нарушения',
        },
        ...(isAdmin
            ? [
                  { key: 'categories' as const, label: 'Сферы' },
                  {
                      key: 'users' as const,
                      label: `Пользователи (${users.length})`,
                  },
              ]
            : []),
        { key: 'logs', label: `Журнал (${logs.length})` },
    ];

    return (
        <>
            <div className="min-h-screen bg-[#f7f6f3] text-[#20211f]">
                <header className="mx-auto flex h-16 w-[min(100%-32px,1440px)] items-center justify-between border-b border-[#e2e0da] md:w-[min(100%-48px,1440px)]">
                    <Link
                        href="/"
                        className="text-[13px] font-medium text-[#555751] hover:text-[#20211f]"
                    >
                        ← Вернуться в КЖиП
                    </Link>

                    <div className="text-[13px] text-[#555751]">
                        {user?.nickname} ·{' '}
                        {isAdmin ? 'Администратор' : 'Модератор'}
                    </div>
                </header>

                <main className="mx-auto w-[min(100%-32px,1440px)] py-8 md:w-[min(100%-48px,1440px)]">
                    <h1 className="mb-5 text-[26px] font-semibold text-[#20211f]">
                        Панель управления
                    </h1>

                    {loading ? (
                        <div className="rounded-[12px] border border-[#e2e0da] bg-white p-10 text-center text-[13px] text-[#777972]">
                            Загрузка данных...
                        </div>
                    ) : (
                    <>

                    <div className="mb-5 flex flex-wrap gap-1 border-b border-[#e2e0da] pb-3">
                        {tabs.map((item) => (
                            <button
                                key={item.key}
                                type="button"
                                onClick={() => setTab(item.key)}
                                className={`min-h-9 cursor-pointer rounded-[7px] border px-3 py-1.5 text-[13px] transition-colors ${
                                    tab === item.key
                                        ? 'border-[#e2e0da] bg-white font-medium text-[#20211f] shadow-[0_1px_2px_#20211f0a]'
                                        : 'border-transparent text-[#555751] hover:bg-[#f0efeb]'
                                }`}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>

                    {tab === 'submissions' && (
                        <div className="space-y-3">
                            <div className="flex items-center justify-end">
                                <select
                                    value={statusFilter}
                                    onChange={(e) =>
                                        setStatusFilter(e.target.value)
                                    }
                                    className="min-h-9 rounded-[7px] border border-[#e2e0da] bg-white px-3 py-1.5 text-[13px] text-[#555751]"
                                >
                                    <option value="all">Все статусы</option>
                                    {statusOptions.map((opt) => (
                                        <option
                                            key={opt.value}
                                            value={opt.value}
                                        >
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {filteredSubmissions.map((sub) => {
                                const draft = statusDrafts[sub.id] ?? {
                                    status: sub.status,
                                    reason: '',
                                };

                                return (
                                    <div
                                        key={sub.id}
                                        className="rounded-[12px] border border-[#e2e0da] bg-white p-4 shadow-[0_1px_2px_#20211f0a]"
                                    >
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div>
                                                <div className="text-[12px] text-[#777972]">
                                                    №{sub.id} · {sub.type_label}{' '}
                                                    · {sub.category_name} ·{' '}
                                                    {sub.author_display} ·{' '}
                                                    {sub.created_at_formatted}
                                                </div>
                                                <div className="mt-1 text-[17px] font-semibold text-[#20211f]">
                                                    {sub.title}
                                                </div>
                                                <div className="mt-1 text-[12px] text-[#555751]">
                                                    Статус:{' '}
                                                    <b>{sub.status_label}</b> ·
                                                    Комментариев:{' '}
                                                    {sub.comments_count} ·{' '}
                                                    {sub.discussion_open
                                                        ? 'Обсуждение открыто'
                                                        : 'Обсуждение закрыто'}
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap gap-1.5">
                                                <Link
                                                    href={`/?open=${sub.id}`}
                                                    className="inline-flex min-h-8 items-center rounded-[7px] border border-[#e2e0da] bg-white px-3 py-1 text-[12px] text-[#20211f] hover:bg-[#f0efeb]"
                                                >
                                                    Открыть
                                                </Link>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        void handleToggleDiscussion(
                                                            sub,
                                                        )
                                                    }
                                                    className="min-h-8 cursor-pointer rounded-[7px] border border-[#e2e0da] bg-white px-3 py-1 text-[12px] text-[#20211f] hover:bg-[#f0efeb]"
                                                >
                                                    {sub.discussion_open
                                                        ? 'Закрыть обсуждение'
                                                        : 'Открыть обсуждение'}
                                                </button>
                                            </div>
                                        </div>

                                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#eeede9] pt-3">
                                            <select
                                                value={draft.status}
                                                onChange={(e) =>
                                                    setStatusDrafts((prev) => ({
                                                        ...prev,
                                                        [sub.id]: {
                                                            ...draft,
                                                            status: e.target
                                                                .value as SubmissionStatus,
                                                        },
                                                    }))
                                                }
                                                className="min-h-9 rounded-[7px] border border-[#e2e0da] bg-white px-2.5 text-[12px] text-[#20211f]"
                                            >
                                                {statusOptions.map((opt) => (
                                                    <option
                                                        key={opt.value}
                                                        value={opt.value}
                                                    >
                                                        {opt.label}
                                                    </option>
                                                ))}
                                            </select>

                                            <input
                                                type="text"
                                                value={draft.reason}
                                                onChange={(e) =>
                                                    setStatusDrafts((prev) => ({
                                                        ...prev,
                                                        [sub.id]: {
                                                            ...draft,
                                                            reason: e.target
                                                                .value,
                                                        },
                                                    }))
                                                }
                                                placeholder="Причина изменения (необязательно)"
                                                className="min-h-9 flex-1 rounded-[7px] border border-[#e2e0da] bg-white px-3 text-[12px] text-[#20211f]"
                                            />

                                            <button
                                                type="button"
                                                onClick={() =>
                                                    void handleSaveStatus(sub)
                                                }
                                                className="min-h-9 cursor-pointer rounded-[7px] bg-[#20211f] px-3.5 text-[12px] font-medium text-white hover:bg-[#3b3c39]"
                                            >
                                                Сохранить статус
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {tab === 'reports' && (
                        <div className="space-y-3">
                            {reports.length === 0 ? (
                                <div className="rounded-[12px] border border-[#e2e0da] bg-white p-8 text-center text-[13px] text-[#777972]">
                                    Жалоб на нарушения пока нет.
                                </div>
                            ) : (
                                reports.map((r) => (
                                    <div
                                        key={r.id}
                                        className="rounded-[12px] border border-[#e2e0da] bg-white p-4 shadow-[0_1px_2px_#20211f0a]"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#777972]">
                                            <span>
                                                Жалоба #{r.id} · Отправитель:{' '}
                                                <b className="text-[#20211f]">
                                                    {r.reporter_nickname}
                                                </b>{' '}
                                                · {r.created_at_formatted}
                                            </span>
                                            <span className="rounded-[5px] bg-[#f0efeb] px-2 py-0.5 text-[11px] text-[#20211f]">
                                                {r.status === 'open'
                                                    ? 'Ожидает'
                                                    : r.status === 'reviewed'
                                                      ? `Рассмотрено (${r.reviewer_nickname ?? 'верх'})`
                                                      : `Отклонено (${r.reviewer_nickname ?? 'верх'})`}
                                            </span>
                                        </div>
                                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[6px] bg-[#f7f6f3] px-3 py-2 text-[12px] text-[#555751]">
                                            <span>
                                                Объект: {r.target_preview}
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
                                        <p className="mt-2 text-[13px] text-[#20211f]">
                                            Причина: {r.reason}
                                        </p>
                                        {r.admin_reply && (
                                            <div className="mt-2.5 rounded-[8px] border border-[#e2e0da] bg-[#f7f6f3] p-3 text-[12px]">
                                                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#777972]">
                                                    <span className="font-semibold text-[#20211f]">
                                                        Ответ (
                                                        {r.replied_by_nickname ??
                                                            'верх'}
                                                        )
                                                    </span>
                                                    {r.replied_at_formatted && (
                                                        <span>
                                                            {
                                                                r.replied_at_formatted
                                                            }
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="whitespace-pre-line text-[#20211f]">
                                                    {r.admin_reply}
                                                </p>
                                            </div>
                                        )}
                                        <div className="mt-3 space-y-2 border-t border-[#eeede9] pt-3">
                                            <textarea
                                                value={replyDrafts[r.id] ?? ''}
                                                onChange={(e) =>
                                                    setReplyDrafts((prev) => ({
                                                        ...prev,
                                                        [r.id]: e.target.value,
                                                    }))
                                                }
                                                placeholder={
                                                    r.admin_reply
                                                        ? 'Обновить ответ отправителю жалобы...'
                                                        : 'Написать ответ отправителю жалобы...'
                                                }
                                                maxLength={2000}
                                                className="min-h-[68px] w-full resize-y rounded-[7px] border border-[#e2e0da] bg-white px-3 py-2 text-[12px] text-[#20211f] placeholder:text-[#777972]"
                                            />
                                            <div className="flex flex-wrap gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        void handleReplyReport(
                                                            r,
                                                        )
                                                    }
                                                    className="min-h-8 cursor-pointer rounded-[6px] border border-[#20211f] bg-white px-3 text-[12px] font-medium text-[#20211f] hover:bg-[#f0efeb]"
                                                >
                                                    {r.admin_reply
                                                        ? 'Обновить ответ'
                                                        : 'Ответить'}
                                                </button>
                                                {r.status === 'open' && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                void handleUpdateReport(
                                                                    r,
                                                                    'reviewed',
                                                                )
                                                            }
                                                            className="min-h-8 cursor-pointer rounded-[6px] bg-[#20211f] px-3 text-[12px] font-medium text-white hover:bg-[#3b3c39]"
                                                        >
                                                            Рассмотрено
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                void handleUpdateReport(
                                                                    r,
                                                                    'dismissed',
                                                                )
                                                            }
                                                            className="min-h-8 cursor-pointer rounded-[6px] border border-[#e2e0da] bg-white px-3 text-[12px] text-[#555751] hover:bg-[#f0efeb]"
                                                        >
                                                            Отклонить
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    )}

                    {tab === 'categories' && isAdmin && (
                        <div className="space-y-4">
                            <form
                                onSubmit={handleCreateCategory}
                                className="rounded-[12px] border border-[#e2e0da] bg-white p-4 shadow-[0_1px_2px_#20211f0a]"
                            >
                                <h2 className="mb-3 text-[14px] font-semibold text-[#20211f]">
                                    Добавить новую сферу
                                </h2>
                                <div className="grid gap-3 sm:grid-cols-[1fr_2fr_160px_auto] sm:items-end">
                                    <label className="grid gap-1 text-[12px] text-[#555751]">
                                        Название сферы
                                        <input
                                            type="text"
                                            required
                                            value={newCatName}
                                            onChange={(e) =>
                                                setNewCatName(e.target.value)
                                            }
                                            placeholder="Например: Творчество"
                                            className="min-h-9 rounded-[7px] border border-[#e2e0da] px-3 text-[13px] text-[#20211f]"
                                        />
                                    </label>
                                    <label className="grid gap-1 text-[12px] text-[#555751]">
                                        Описание (подсказка в форме)
                                        <input
                                            type="text"
                                            value={newCatDesc}
                                            onChange={(e) =>
                                                setNewCatDesc(e.target.value)
                                            }
                                            placeholder="Кратко о том, какие вопросы сюда писать"
                                            className="min-h-9 rounded-[7px] border border-[#e2e0da] px-3 text-[13px] text-[#20211f]"
                                        />
                                    </label>
                                    <label className="grid gap-1 text-[12px] text-[#555751]">
                                        Порядок в списке
                                        <input
                                            type="number"
                                            min={0}
                                            value={newCatOrder}
                                            onChange={(e) =>
                                                setNewCatOrder(e.target.value)
                                            }
                                            title="Чем меньше число, тем выше сфера в боковом списке"
                                            className="min-h-9 rounded-[7px] border border-[#e2e0da] px-3 text-[13px] text-[#20211f]"
                                        />
                                    </label>
                                    <button
                                        type="submit"
                                        className="min-h-9 cursor-pointer rounded-[7px] bg-[#20211f] px-4 text-[13px] font-medium text-white hover:bg-[#3b3c39]"
                                    >
                                        Добавить
                                    </button>
                                </div>
                            </form>

                            <div className="space-y-2">
                                {categories.map((cat) => (
                                    <div
                                        key={cat.id}
                                        className="rounded-[12px] border border-[#e2e0da] bg-white p-4 shadow-[0_1px_2px_#20211f0a]"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <div>
                                                <div className="text-[14px] font-medium text-[#20211f]">
                                                    {cat.name}{' '}
                                                    {!cat.is_active && (
                                                        <span className="text-[12px] text-[#777972]">
                                                            (отключена)
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-[12px] text-[#555751]">
                                                    {cat.description ||
                                                        'Без описания'}{' '}
                                                    · Порядок: {cat.sort_order}{' '}
                                                    · Обращений:{' '}
                                                    {cat.submissions_count}
                                                </div>
                                            </div>

                                            <div className="flex gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setEditingCatId(
                                                            editingCatId ===
                                                                cat.id
                                                                ? null
                                                                : cat.id,
                                                        );
                                                        setCatNameDraft(
                                                            cat.name,
                                                        );
                                                        setCatDescDraft(
                                                            cat.description ??
                                                                '',
                                                        );
                                                        setCatOrderDraft(
                                                            String(
                                                                cat.sort_order,
                                                            ),
                                                        );
                                                    }}
                                                    className="min-h-8 cursor-pointer rounded-[7px] border border-[#e2e0da] bg-white px-3 text-[12px] text-[#20211f] hover:bg-[#f0efeb]"
                                                >
                                                    Изменить
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        void handleToggleCategory(
                                                            cat,
                                                        )
                                                    }
                                                    className="min-h-8 cursor-pointer rounded-[7px] border border-[#e2e0da] bg-white px-3 text-[12px] text-[#20211f] hover:bg-[#f0efeb]"
                                                >
                                                    {cat.is_active
                                                        ? 'Отключить'
                                                        : 'Включить'}
                                                </button>
                                            </div>
                                        </div>

                                        {editingCatId === cat.id && (
                                            <div className="mt-3 grid gap-2 border-t border-[#eeede9] pt-3 sm:grid-cols-[1fr_2fr_120px_auto]">
                                                <input
                                                    type="text"
                                                    value={catNameDraft}
                                                    onChange={(e) =>
                                                        setCatNameDraft(
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder="Название"
                                                    className="min-h-8 rounded-[6px] border border-[#e2e0da] px-2.5 text-[12px]"
                                                />
                                                <input
                                                    type="text"
                                                    value={catDescDraft}
                                                    onChange={(e) =>
                                                        setCatDescDraft(
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder="Описание"
                                                    className="min-h-8 rounded-[6px] border border-[#e2e0da] px-2.5 text-[12px]"
                                                />
                                                <input
                                                    type="number"
                                                    min={0}
                                                    value={catOrderDraft}
                                                    onChange={(e) =>
                                                        setCatOrderDraft(
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder="Порядок"
                                                    className="min-h-8 rounded-[6px] border border-[#e2e0da] px-2.5 text-[12px]"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        void handleSaveCategory(
                                                            cat,
                                                        )
                                                    }
                                                    className="min-h-8 cursor-pointer rounded-[6px] bg-[#20211f] px-3 text-[12px] font-medium text-white"
                                                >
                                                    Сохранить
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {tab === 'users' && isAdmin && (
                        <div className="space-y-3">
                            {tempPasswordInfo && (
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#20211f] bg-white p-4 text-[13px]">
                                    <span>
                                        Временный пароль для{' '}
                                        <b>{tempPasswordInfo.nickname}</b>:{' '}
                                        <code className="rounded bg-[#f0efeb] px-2 py-0.5 font-mono font-semibold">
                                            {tempPasswordInfo.password}
                                        </code>
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setTempPasswordInfo(null)
                                        }
                                        className="cursor-pointer text-[12px] text-[#555751] underline"
                                    >
                                        Скрыть
                                    </button>
                                </div>
                            )}

                            <input
                                type="search"
                                value={userSearch}
                                onChange={(e) => setUserSearch(e.target.value)}
                                placeholder="Поиск пользователя по имени или ID персонажа..."
                                className="min-h-9 w-full max-w-md rounded-[8px] border border-[#e2e0da] bg-white px-3 text-[13px] text-[#20211f]"
                            />

                            {filteredUsers.map((u) => (
                                <div
                                    key={u.id}
                                    className="rounded-[12px] border border-[#e2e0da] bg-white p-4 shadow-[0_1px_2px_#20211f0a]"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <div className="text-[14px] font-medium text-[#20211f]">
                                                {u.nickname}{' '}
                                                <span className="text-[12px] font-normal text-[#777972]">
                                                    · ID персонажа:{' '}
                                                    {u.character_id}
                                                </span>
                                            </div>
                                            <div className="mt-1 text-[12px] text-[#555751]">
                                                Роль: <b>{u.role}</b> ·
                                                Обращений: {u.submissions_count}{' '}
                                                · Комментариев:{' '}
                                                {u.comments_count} ·
                                                Зарегистрирован:{' '}
                                                {u.created_at_formatted}
                                            </div>
                                            {(u.is_muted ||
                                                !u.can_create_submissions ||
                                                !u.can_comment) && (
                                                <div className="mt-1 text-[12px] text-[#9b4d42]">
                                                    Ограничения:{' '}
                                                    {u.is_muted &&
                                                        `ограничен до ${u.muted_until_formatted}; `}
                                                    {!u.can_create_submissions &&
                                                        'запрет на обращения; '}
                                                    {!u.can_comment &&
                                                        'запрет на комментарии; '}
                                                    {u.mute_reason &&
                                                        `(${u.mute_reason})`}
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex flex-wrap gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setEditingUserId(
                                                        editingUserId === u.id
                                                            ? null
                                                            : u.id,
                                                    );
                                                    setUserNicknameDraft(
                                                        u.nickname,
                                                    );
                                                    setUserRoleDraft(u.role);
                                                }}
                                                className="min-h-8 cursor-pointer rounded-[6px] border border-[#e2e0da] bg-white px-2.5 text-[12px] text-[#20211f] hover:bg-[#f0efeb]"
                                            >
                                                Имя / Роль
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setRestrictUserId(
                                                        restrictUserId === u.id
                                                            ? null
                                                            : u.id,
                                                    );
                                                    setCanSubmitDraft(
                                                        u.can_create_submissions,
                                                    );
                                                    setCanCommentDraft(
                                                        u.can_comment,
                                                    );
                                                    setMuteHoursDraft('0');
                                                    setMuteReasonDraft(
                                                        u.mute_reason ?? '',
                                                    );
                                                }}
                                                className="min-h-8 cursor-pointer rounded-[6px] border border-[#e2e0da] bg-white px-2.5 text-[12px] text-[#20211f] hover:bg-[#f0efeb]"
                                            >
                                                Ограничить
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() =>
                                                    void handleResetPassword(u)
                                                }
                                                className="min-h-8 cursor-pointer rounded-[6px] border border-[#e2e0da] bg-white px-2.5 text-[12px] text-[#20211f] hover:bg-[#f0efeb]"
                                            >
                                                Сбросить пароль
                                            </button>

                                            {u.id !== user?.id && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        void handleDeleteUser(u)
                                                    }
                                                    className="min-h-8 cursor-pointer rounded-[6px] border border-[#e2e0da] bg-white px-2.5 text-[12px] text-[#9b4d42] hover:bg-[#f3eded]"
                                                >
                                                    Удалить
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {editingUserId === u.id && (
                                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#eeede9] pt-3">
                                            <input
                                                type="text"
                                                value={userNicknameDraft}
                                                onChange={(e) =>
                                                    setUserNicknameDraft(
                                                        e.target.value,
                                                    )
                                                }
                                                className="min-h-8 rounded-[6px] border border-[#e2e0da] px-2.5 text-[12px]"
                                            />
                                            <select
                                                value={userRoleDraft}
                                                onChange={(e) =>
                                                    setUserRoleDraft(
                                                        e.target
                                                            .value as UserRole,
                                                    )
                                                }
                                                className="min-h-8 rounded-[6px] border border-[#e2e0da] bg-white px-2.5 text-[12px]"
                                            >
                                                <option value="user">
                                                    user (участник)
                                                </option>
                                                <option value="coauthor">
                                                    coauthor (модератор)
                                                </option>
                                                <option value="admin">
                                                    admin (администратор)
                                                </option>
                                            </select>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    void handleSaveUser(u.id)
                                                }
                                                className="min-h-8 cursor-pointer rounded-[6px] bg-[#20211f] px-3 text-[12px] font-medium text-white"
                                            >
                                                Сохранить
                                            </button>
                                        </div>
                                    )}

                                    {restrictUserId === u.id && (
                                        <div className="mt-3 space-y-2.5 border-t border-[#eeede9] pt-3 text-[12px]">
                                            <div className="flex flex-wrap gap-4">
                                                <label className="flex cursor-pointer items-center gap-1.5">
                                                    <input
                                                        type="checkbox"
                                                        checked={canSubmitDraft}
                                                        onChange={(e) =>
                                                            setCanSubmitDraft(
                                                                e.target
                                                                    .checked,
                                                            )
                                                        }
                                                    />
                                                    <span>
                                                        Может писать обращения
                                                    </span>
                                                </label>
                                                <label className="flex cursor-pointer items-center gap-1.5">
                                                    <input
                                                        type="checkbox"
                                                        checked={
                                                            canCommentDraft
                                                        }
                                                        onChange={(e) =>
                                                            setCanCommentDraft(
                                                                e.target
                                                                    .checked,
                                                            )
                                                        }
                                                    />
                                                    <span>
                                                        Может комментировать
                                                    </span>
                                                </label>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <select
                                                    value={muteHoursDraft}
                                                    onChange={(e) =>
                                                        setMuteHoursDraft(
                                                            e.target.value,
                                                        )
                                                    }
                                                    className="min-h-8 rounded-[6px] border border-[#e2e0da] bg-white px-2.5"
                                                >
                                                    <option value="0">
                                                        Без временного ограничения
                                                    </option>
                                                    <option value="1">
                                                        Ограничить на 1 час
                                                    </option>
                                                    <option value="6">
                                                        Ограничить на 6 часов
                                                    </option>
                                                    <option value="24">
                                                        Ограничить на 24 часа
                                                    </option>
                                                    <option value="72">
                                                        Ограничить на 3 дня
                                                    </option>
                                                    <option value="168">
                                                        Ограничить на 7 дней
                                                    </option>
                                                    <option value="720">
                                                        Ограничить на 30 дней
                                                    </option>
                                                </select>
                                                <input
                                                    type="text"
                                                    value={muteReasonDraft}
                                                    onChange={(e) =>
                                                        setMuteReasonDraft(
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder="Причина ограничения"
                                                    className="min-h-8 flex-1 rounded-[6px] border border-[#e2e0da] px-2.5"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        void handleSaveRestrictions(
                                                            u.id,
                                                        )
                                                    }
                                                    className="min-h-8 cursor-pointer rounded-[6px] bg-[#20211f] px-3 font-medium text-white"
                                                >
                                                    Применить
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}

                    {tab === 'logs' && (
                        <div className="space-y-2">
                            {logs.length === 0 ? (
                                <div className="rounded-[12px] border border-[#e2e0da] bg-white p-8 text-center text-[13px] text-[#777972]">
                                    Журнал модерации пока пуст.
                                </div>
                            ) : (
                                logs.map((log) => (
                                    <div
                                        key={log.id}
                                        className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#e2e0da] bg-white px-4 py-2.5 text-[12px]"
                                    >
                                        <span>
                                            <b>{log.actor_nickname}</b>{' '}
                                            {log.summary}
                                            {log.reason &&
                                                ` — Причина: ${log.reason}`}
                                        </span>
                                        <span className="text-[#777972]">
                                            {log.created_at_formatted}
                                        </span>
                                    </div>
                                ))
                            )}
                        </div>
                    )}
                    </>
                    )}
                </main>
            </div>
        </>
    );
}
