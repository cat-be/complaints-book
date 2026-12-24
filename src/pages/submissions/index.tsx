import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CreateSubmissionModal } from '@/components/kzhip/CreateSubmissionModal';
import { Filters } from '@/components/kzhip/Filters';
import { Header } from '@/components/kzhip/Header';
import { MobileCategories } from '@/components/kzhip/MobileCategories';
import { ReportModal } from '@/components/kzhip/ReportModal';
import { RulesGuidelines } from '@/components/kzhip/RulesGuidelines';
import { Sidebar } from '@/components/kzhip/Sidebar';
import { SubmissionDetail } from '@/components/kzhip/SubmissionDetail';
import { SubmissionList } from '@/components/kzhip/SubmissionList';
import { apiGet, apiJson } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { navigate, replaceHashSearch, useLocation } from '@/lib/router';
import type { User } from '@/types';
import type {
    CategoryItem,
    CommentItem,
    NotificationItem,
    NotificationsState,
    NotifyMode,
    ReportTarget,
    StatusOption,
    SubmissionDetailData,
    SubmissionFilters,
    SubmissionItem,
    SubmissionStatus,
    SubmissionType,
} from '@/types/kzhip';

type BootstrapResponse = {
    user: User | null;
    notifications: NotificationsState;
    submissions: SubmissionItem[];
    activeCategories: CategoryItem[];
    sidebarCategories: CategoryItem[];
    statusOptions: StatusOption[];
};

export default function SubmissionsIndex() {
    const {
        user,
        notifications: notificationsState,
        setUser,
        setNotifications: setNotificationsState,
    } = useAuth();
    const location = useLocation();

    const [feedLoading, setFeedLoading] = useState(true);
    const [submissionItems, setSubmissionItems] = useState<SubmissionItem[]>(
        [],
    );
    const [activeCategories, setActiveCategories] = useState<CategoryItem[]>(
        [],
    );
    const [sidebarCategories, setSidebarCategories] = useState<CategoryItem[]>(
        [],
    );
    const [statusOptions, setStatusOptions] = useState<StatusOption[]>([]);

    const [createOpen, setCreateOpen] = useState(false);
    const [detailOpen, setDetailOpen] = useState(false);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailExtraLoading, setDetailExtraLoading] = useState(false);
    const [detailError, setDetailError] = useState(false);
    const [detailData, setDetailData] = useState<SubmissionDetailData | null>(
        null,
    );
    const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
    const feedInFlightRef = useRef(false);
    const detailInFlightRef = useRef(false);

    const initialParams = useMemo(
        () => new URLSearchParams(location.search),
        [],
    );

    const [typeFilter, setTypeFilter] = useState<'all' | SubmissionType>(() => {
        const t = initialParams.get('type');
        return t === 'complaint' || t === 'suggestion' ? t : 'all';
    });
    const [statusFilter, setStatusFilter] = useState<
        SubmissionFilters['status']
    >(() => {
        const s = initialParams.get('status') as SubmissionStatus | null;
        return s || 'all';
    });
    const [categoryFilter, setCategoryFilter] = useState<string>(
        () => initialParams.get('category') || 'all',
    );
    const [searchInput, setSearchInput] = useState(
        () => initialParams.get('search') || '',
    );

    const loadFeed = useCallback(
        async (silent = false) => {
            if (silent && feedInFlightRef.current) {
                return;
            }
            feedInFlightRef.current = true;
            try {
                const data = await apiGet<BootstrapResponse>('/bootstrap');
                setSubmissionItems(data.submissions);
                setActiveCategories(data.activeCategories);
                setSidebarCategories(data.sidebarCategories);
                setStatusOptions(data.statusOptions);
                if (data.user !== undefined) {
                    setUser(data.user);
                }
                if (data.notifications) {
                    setNotificationsState(data.notifications);
                }
            } catch {
                if (!silent) {
                    toast.error('Не удалось загрузить список обращений.');
                }
            } finally {
                feedInFlightRef.current = false;
                if (!silent) {
                    setFeedLoading(false);
                }
            }
        },
        [setNotificationsState, setUser],
    );

    useEffect(() => {
        void loadFeed(false);

        const syncFeed = () => {
            if (document.visibilityState === 'visible') {
                void loadFeed(true);
            }
        };

        const interval = window.setInterval(syncFeed, 20000);
        window.addEventListener('focus', syncFeed);
        document.addEventListener('visibilitychange', syncFeed);

        return () => {
            window.clearInterval(interval);
            window.removeEventListener('focus', syncFeed);
            document.removeEventListener('visibilitychange', syncFeed);
        };
    }, [loadFeed]);

    const pendingOpenId = useMemo(() => {
        const openId = Number(new URLSearchParams(location.search).get('open'));
        return Number.isInteger(openId) && openId > 0 ? openId : null;
    }, [location.search]);

    useEffect(() => {
        const params = new URLSearchParams();
        if (typeFilter !== 'all') params.set('type', typeFilter);
        if (statusFilter !== 'all') params.set('status', statusFilter);
        if (categoryFilter !== 'all') params.set('category', categoryFilter);
        if (searchInput.trim() !== '') params.set('search', searchInput.trim());

        replaceHashSearch(params.toString());
    }, [typeFilter, statusFilter, categoryFilter, searchInput]);

    const filteredSubmissions = useMemo(() => {
        const q = searchInput.trim().toLowerCase();

        return submissionItems.filter((item) => {
            if (typeFilter !== 'all' && item.type !== typeFilter) {
                return false;
            }

            if (statusFilter !== 'all' && item.status !== statusFilter) {
                return false;
            }

            if (
                categoryFilter !== 'all' &&
                item.category?.slug !== categoryFilter
            ) {
                return false;
            }

            if (q !== '') {
                const haystack =
                    `${item.title} ${item.content}`.toLowerCase();
                if (!haystack.includes(q)) {
                    return false;
                }
            }

            return true;
        });
    }, [submissionItems, typeFilter, statusFilter, categoryFilter, searchInput]);

    const loadSubmissionDetail = useCallback(
        async (
            submissionId: number,
            opts: { silent?: boolean; hasPreview?: boolean } = {},
        ) => {
            const { silent = false, hasPreview = false } = opts;
            if (silent && detailInFlightRef.current) {
                return;
            }
            detailInFlightRef.current = true;

            if (!silent) {
                setDetailError(false);
                if (hasPreview) {
                    setDetailLoading(false);
                    setDetailExtraLoading(true);
                } else {
                    setDetailLoading(true);
                    setDetailExtraLoading(false);
                }
            }

            try {
                const path = silent
                    ? `/submissions/${submissionId}?skip_files=1`
                    : `/submissions/${submissionId}`;
                const detail = await apiGet<SubmissionDetailData>(path);
                setDetailData((prev) => {
                    if (silent && prev && prev.id === detail.id) {
                        return { ...detail, evidence_files: prev.evidence_files };
                    }
                    return detail;
                });
                setDetailError(false);

                setSubmissionItems((items) =>
                    items.map((item) =>
                        item.id === detail.id
                            ? {
                                  ...item,
                                  status: detail.status,
                                  status_label: detail.status_label,
                                  discussion_open: detail.discussion_open,
                                  positive_count: detail.positive_count,
                                  negative_count: detail.negative_count,
                                  user_reaction: detail.user_reaction,
                                  notify_mode: detail.notify_mode,
                                  comments_count: detail.comments.length,
                              }
                            : item,
                    ),
                );
            } catch {
                if (!silent) {
                    setDetailError(true);
                    if (!hasPreview) {
                        toast.error(
                            'Не удалось загрузить подробности обращения.',
                        );
                        setDetailOpen(false);
                    }
                }
            } finally {
                detailInFlightRef.current = false;
                if (!silent) {
                    setDetailLoading(false);
                    setDetailExtraLoading(false);
                }
            }
        },
        [],
    );

    const activeDetailId = detailOpen ? (detailData?.id ?? null) : null;

    useEffect(() => {
        if (activeDetailId === null) {
            return;
        }

        const syncDetail = () => {
            if (document.visibilityState === 'visible') {
                void loadSubmissionDetail(activeDetailId, { silent: true });
            }
        };

        const interval = window.setInterval(syncDetail, 6000);
        window.addEventListener('focus', syncDetail);
        document.addEventListener('visibilitychange', syncDetail);

        return () => {
            window.clearInterval(interval);
            window.removeEventListener('focus', syncDetail);
            document.removeEventListener('visibilitychange', syncDetail);
        };
    }, [activeDetailId, loadSubmissionDetail]);

    useEffect(() => {
        if (pendingOpenId !== null) {
            setDetailOpen(true);
            void loadSubmissionDetail(pendingOpenId);
        }
    }, [pendingOpenId, loadSubmissionDetail]);

    const handleOpenDetail = (submissionId: number) => {
        const preview = submissionItems.find((s) => s.id === submissionId);
        if (preview) {
            setDetailData({
                id: preview.id,
                type: preview.type,
                type_label: preview.type_label,
                status: preview.status,
                status_label: preview.status_label,
                title: preview.title,
                content: preview.content,
                pros: preview.pros,
                cons: preview.cons,
                is_anonymous: preview.is_anonymous,
                author_display: preview.author_display,
                category: preview.category,
                discussion_open: preview.discussion_open,
                positive_count: preview.positive_count,
                negative_count: preview.negative_count,
                user_reaction: preview.user_reaction,
                notify_mode: preview.notify_mode,
                created_at_formatted: preview.created_at_formatted,
                can_view_evidence: false,
                evidence: null,
                evidence_files: [],
                has_evidence: false,
                status_history: [],
                comments: [],
            });
            setDetailOpen(true);
            void loadSubmissionDetail(submissionId, { hasPreview: true });
            return;
        }

        setDetailData(null);
        setDetailOpen(true);
        void loadSubmissionDetail(submissionId);
    };

    const handleToggleReaction = async (
        submissionId: number,
        value: -1 | 1,
    ) => {
        if (!user) {
            toast.info('Войдите в аккаунт, чтобы поставить реакцию.');
            navigate('/login');
            return;
        }

        const applyOptimistic = (
            prevReaction: -1 | 1 | null,
            pos: number,
            neg: number,
        ) => {
            let nextPos = pos;
            let nextNeg = neg;
            let nextReaction: -1 | 1 | null = value;

            if (prevReaction === value) {
                nextReaction = null;
                if (value === 1) nextPos = Math.max(0, nextPos - 1);
                else nextNeg = Math.max(0, nextNeg - 1);
            } else {
                if (prevReaction === 1) nextPos = Math.max(0, nextPos - 1);
                if (prevReaction === -1) nextNeg = Math.max(0, nextNeg - 1);
                if (value === 1) nextPos += 1;
                else nextNeg += 1;
            }

            return {
                positive_count: nextPos,
                negative_count: nextNeg,
                user_reaction: nextReaction,
            };
        };

        const snapshotItems = submissionItems;
        const snapshotDetail = detailData;

        setSubmissionItems((items) =>
            items.map((item) => {
                if (item.id !== submissionId) return item;
                return {
                    ...item,
                    ...applyOptimistic(
                        item.user_reaction,
                        item.positive_count,
                        item.negative_count,
                    ),
                };
            }),
        );

        setDetailData((prev) => {
            if (!prev || prev.id !== submissionId) return prev;
            return {
                ...prev,
                ...applyOptimistic(
                    prev.user_reaction,
                    prev.positive_count,
                    prev.negative_count,
                ),
            };
        });

        try {
            const serverState = await apiJson<{
                positive_count: number;
                negative_count: number;
                user_reaction: -1 | 1 | null;
            }>(`/submissions/${submissionId}/reaction`, 'POST', { value });

            setSubmissionItems((items) =>
                items.map((item) =>
                    item.id === submissionId
                        ? { ...item, ...serverState }
                        : item,
                ),
            );
            setDetailData((prev) =>
                prev && prev.id === submissionId
                    ? { ...prev, ...serverState }
                    : prev,
            );
        } catch {
            setSubmissionItems(snapshotItems);
            setDetailData(snapshotDetail);
            toast.error('Не удалось обновить реакцию.');
        }
    };

    const handleChangeSubscription = async (
        submissionId: number,
        mode: NotifyMode,
    ) => {
        if (!user) return;

        const snapshotItems = submissionItems;
        const snapshotDetail = detailData;

        setSubmissionItems((items) =>
            items.map((item) =>
                item.id === submissionId ? { ...item, notify_mode: mode } : item,
            ),
        );
        setDetailData((prev) =>
            prev && prev.id === submissionId
                ? { ...prev, notify_mode: mode }
                : prev,
        );

        try {
            const res = await apiJson<{ message: string; notify_mode: NotifyMode }>(
                `/submissions/${submissionId}/subscription`,
                'PATCH',
                { notify_mode: mode },
            );
            toast.success(res.message);
        } catch {
            setSubmissionItems(snapshotItems);
            setDetailData(snapshotDetail);
            toast.error('Не удалось обновить настройки уведомлений.');
        }
    };

    const handleSelectNotification = async (item: NotificationItem) => {
        if (!item.is_read) {
            setNotificationsState((prev) => ({
                unread_count: Math.max(0, prev.unread_count - 1),
                items: prev.items.map((n) =>
                    n.id === item.id ? { ...n, is_read: true } : n,
                ),
            }));
            void apiJson(`/notifications/${item.id}/read`, 'POST').catch(
                () => {},
            );
        }

        if (item.type === 'report_new') {
            navigate('/admin?tab=reports');
            return;
        }

        if (item.type === 'report_reply') {
            navigate('/my-reports');
            return;
        }

        if (item.submission_id !== null) {
            handleOpenDetail(item.submission_id);
        }
    };

    const handleMarkAllNotificationsRead = async () => {
        setNotificationsState((prev) => ({
            unread_count: 0,
            items: prev.items.map((n) => ({ ...n, is_read: true })),
        }));
        try {
            await apiJson('/notifications/read-all', 'POST');
        } catch {
            toast.error('Не удалось отметить уведомления.');
        }
    };

    const handleCommentCreated = (submissionId: number, comment: CommentItem) => {
        setDetailData((prev) =>
            prev && prev.id === submissionId
                ? { ...prev, comments: [...prev.comments, comment] }
                : prev,
        );
        setSubmissionItems((items) =>
            items.map((item) =>
                item.id === submissionId
                    ? { ...item, comments_count: item.comments_count + 1 }
                    : item,
            ),
        );
    };

    const handleCommentUpdated = (submissionId: number, comment: CommentItem) => {
        setDetailData((prev) =>
            prev && prev.id === submissionId
                ? {
                      ...prev,
                      comments: prev.comments.map((c) =>
                          c.id === comment.id ? comment : c,
                      ),
                  }
                : prev,
        );
    };

    const handleOpenCreate = () => {
        if (!user) {
            toast.info('Чтобы написать обращение, войдите в аккаунт.');
            navigate('/login');
            return;
        }

        setCreateOpen(true);
    };

    const handleOpenReport = (target: ReportTarget) => {
        if (!user) {
            toast.info('Войдите в аккаунт, чтобы отправить жалобу.');
            navigate('/login');
            return;
        }

        setReportTarget(target);
    };

    const hasActiveFilters =
        typeFilter !== 'all' ||
        statusFilter !== 'all' ||
        categoryFilter !== 'all' ||
        searchInput.trim() !== '';

    const activeFilters: SubmissionFilters = {
        type: typeFilter,
        status: statusFilter,
        category: categoryFilter,
        search: searchInput,
    };

    return (
        <>
            <div className="min-h-screen overflow-x-hidden bg-[#f7f6f3] text-[#20211f]">
                <Header
                    user={user}
                    notifications={notificationsState}
                    onOpenCreate={handleOpenCreate}
                    onSelectNotification={(item) =>
                        void handleSelectNotification(item)
                    }
                    onMarkAllNotificationsRead={() =>
                        void handleMarkAllNotificationsRead()
                    }
                />

                <main className="mx-auto w-[min(100%-24px,1440px)] md:w-[min(100%-48px,1440px)]">
                    <section className="pt-5 pb-4 sm:pt-8 sm:pb-6">
                        <h1 className="text-[22px] leading-[1.2] font-semibold text-[#20211f] sm:text-[30px]">
                            Книга жалоб и предложений
                        </h1>
                    </section>

                    <RulesGuidelines />

                    <MobileCategories
                        categories={sidebarCategories}
                        selectedCategory={categoryFilter}
                        onSelectCategory={setCategoryFilter}
                    />

                    <Filters
                        filters={activeFilters}
                        statusOptions={statusOptions}
                        searchInput={searchInput}
                        onSearchInputChange={setSearchInput}
                        onTypeChange={setTypeFilter}
                        onStatusChange={setStatusFilter}
                    />

                    <div className="grid grid-cols-1 gap-5 pt-4 pb-14 md:grid-cols-[248px_minmax(0,1fr)]">
                        <div className="order-2 md:order-1">
                            <Sidebar
                                categories={sidebarCategories}
                                selectedCategory={categoryFilter}
                                selectedStatus={statusFilter}
                                onSelectCategory={setCategoryFilter}
                                onSelectStatus={setStatusFilter}
                            />
                        </div>

                        <div className="order-1 md:order-2">
                            {feedLoading ? (
                                <div className="rounded-[12px] border border-[#e2e0da] bg-white p-10 text-center text-[13px] text-[#777972]">
                                    Загрузка обращений...
                                </div>
                            ) : (
                                <SubmissionList
                                    submissions={filteredSubmissions}
                                    hasActiveFilters={hasActiveFilters}
                                    isAuthenticated={user !== null}
                                    onOpenDetail={handleOpenDetail}
                                    onToggleReaction={handleToggleReaction}
                                    onChangeSubscription={handleChangeSubscription}
                                    onReport={handleOpenReport}
                                />
                            )}
                        </div>
                    </div>
                </main>
            </div>

            <CreateSubmissionModal
                open={createOpen}
                user={user}
                categories={activeCategories}
                onClose={() => setCreateOpen(false)}
                onSuccess={() => {
                    setCreateOpen(false);
                    void loadFeed();
                }}
            />

            <SubmissionDetail
                open={detailOpen}
                loading={detailLoading}
                detailsLoading={detailExtraLoading}
                detailsError={detailError}
                detail={detailData}
                user={user}
                onClose={() => {
                    setDetailOpen(false);
                    setDetailData(null);
                    setDetailError(false);
                }}
                onRetry={() => {
                    if (detailData?.id) {
                        void loadSubmissionDetail(detailData.id, {
                            hasPreview: true,
                        });
                    }
                }}
                onToggleReaction={handleToggleReaction}
                onChangeSubscription={handleChangeSubscription}
                onReport={handleOpenReport}
                onCommentCreated={handleCommentCreated}
                onCommentUpdated={handleCommentUpdated}
            />

            <ReportModal
                key={
                    reportTarget
                        ? `${reportTarget.type}-${reportTarget.id}`
                        : 'closed'
                }
                target={reportTarget}
                onClose={() => setReportTarget(null)}
            />
        </>
    );
}
