import { ArrowDown, ArrowUp } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CommentForm } from '@/components/kzhip/CommentForm';
import { CommentList } from '@/components/kzhip/CommentList';
import { BBCodeText } from '@/lib/bbcode';
import type { QuoteJumpTarget } from '@/lib/bbcode';
import type { User } from '@/types';
import type {
    CommentItem,
    NotifyMode,
    ReportTarget,
    SubmissionDetailData,
    SubmissionStatus,
} from '@/types/kzhip';

type Props = {
    open: boolean;
    loading: boolean;
    detailsLoading?: boolean;
    detailsError?: boolean;
    detail: SubmissionDetailData | null;
    user: User | null;
    onClose: () => void;
    onRetry?: () => void;
    onToggleReaction: (submissionId: number, value: -1 | 1) => void;
    onChangeSubscription: (submissionId: number, mode: NotifyMode) => void;
    onReport: (target: ReportTarget) => void;
    onCommentCreated: (submissionId: number, comment: CommentItem) => void;
    onCommentUpdated: (submissionId: number, comment: CommentItem) => void;
};

type SelectionQuote = {
    text: string;
    source: 'submission' | 'comment';
    id?: number;
    author: string;
    top: number;
    left: number;
};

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

export function SubmissionDetail({
    open,
    loading,
    detailsLoading = false,
    detailsError = false,
    detail,
    user,
    onClose,
    onRetry,
    onToggleReaction,
    onChangeSubscription,
    onReport,
    onCommentCreated,
    onCommentUpdated,
}: Props) {
    const [replyTo, setReplyTo] = useState<CommentItem | null>(null);
    const [commentDraft, setCommentDraft] = useState('');
    const [expandedBranches, setExpandedBranches] = useState<
        Record<number, boolean>
    >({});
    const [highlightedTarget, setHighlightedTarget] = useState<string | null>(
        null,
    );
    const [selectionQuote, setSelectionQuote] = useState<SelectionQuote | null>(
        null,
    );
    const [canScrollModal, setCanScrollModal] = useState(false);
    const [scrollDirection, setScrollDirection] = useState<'down' | 'up'>(
        'down',
    );

    const modalScrollRef = useRef<HTMLDivElement | null>(null);
    const commentTextareaRef = useRef<HTMLTextAreaElement | null>(null);
    const formSectionRef = useRef<HTMLDivElement | null>(null);
    const highlightTimerRef = useRef<number | null>(null);

    const updateScrollIndicator = useCallback(() => {
        const el = modalScrollRef.current;
        if (!el) {
            setCanScrollModal(false);
            return;
        }
        const maxScroll = el.scrollHeight - el.clientHeight;
        if (maxScroll <= 40) {
            setCanScrollModal(false);
            setScrollDirection('down');
            return;
        }
        setCanScrollModal(true);
        setScrollDirection(el.scrollTop >= maxScroll * 0.45 ? 'up' : 'down');
    }, []);

    useEffect(() => {
        if (open && detail && modalScrollRef.current) {
            modalScrollRef.current.scrollTop = 0;
        }
        setReplyTo(null);
        setCommentDraft('');
        setExpandedBranches({});
        setSelectionQuote(null);
        setHighlightedTarget(null);
        requestAnimationFrame(updateScrollIndicator);
    }, [open, detail?.id, updateScrollIndicator]);

    useEffect(() => {
        if (!open) return;
        const id = requestAnimationFrame(updateScrollIndicator);
        window.addEventListener('resize', updateScrollIndicator);
        return () => {
            cancelAnimationFrame(id);
            window.removeEventListener('resize', updateScrollIndicator);
        };
    }, [
        open,
        loading,
        detail?.comments.length,
        expandedBranches,
        updateScrollIndicator,
    ]);

    useEffect(() => {
        return () => {
            if (highlightTimerRef.current !== null) {
                window.clearTimeout(highlightTimerRef.current);
            }
        };
    }, []);

    if (!open) {
        return null;
    }

    const isModerator =
        user?.role === 'coauthor' || user?.role === 'admin';

    const triggerHighlight = (domId: string) => {
        setHighlightedTarget(domId);
        if (highlightTimerRef.current !== null) {
            window.clearTimeout(highlightTimerRef.current);
        }
        highlightTimerRef.current = window.setTimeout(() => {
            setHighlightedTarget(null);
        }, 2500);
    };

    const handleQuoteClick = (target: QuoteJumpTarget) => {
        if (!detail) return;

        if (target.source === 'submission') {
            const el = document.getElementById('submission-content');
            el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            triggerHighlight('submission-content');
            return;
        }

        if (target.source === 'comment' && target.id) {
            const byId = new Map(detail.comments.map((c) => [c.id, c]));
            const ancestors: Record<number, boolean> = {};
            let current = byId.get(target.id);
            while (current?.parent_id) {
                ancestors[current.parent_id] = true;
                current = byId.get(current.parent_id);
            }
            if (Object.keys(ancestors).length > 0) {
                setExpandedBranches((prev) => ({ ...prev, ...ancestors }));
            }

            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    const el = document.getElementById(`comment-${target.id}`);
                    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    triggerHighlight(`comment-${target.id}`);
                });
            });
        }
    };

    const handleTextMouseUp = () => {
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed) {
            setSelectionQuote(null);
            return;
        }

        const selectedText = selection.toString().trim();
        if (selectedText.length < 2) {
            setSelectionQuote(null);
            return;
        }

        const anchorNode = selection.anchorNode;
        const anchorEl =
            anchorNode instanceof HTMLElement
                ? anchorNode
                : anchorNode?.parentElement;
        const sourceEl = anchorEl?.closest<HTMLElement>('[data-quote-source]');

        if (!sourceEl || !modalScrollRef.current?.contains(sourceEl)) {
            setSelectionQuote(null);
            return;
        }

        const source = sourceEl.dataset.quoteSource as
            | 'submission'
            | 'comment'
            | undefined;
        if (!source) {
            setSelectionQuote(null);
            return;
        }

        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();

        setSelectionQuote({
            text: selectedText.slice(0, 500),
            source,
            id: sourceEl.dataset.quoteId
                ? Number(sourceEl.dataset.quoteId)
                : undefined,
            author: sourceEl.dataset.quoteAuthor || 'Участник',
            top: Math.max(12, rect.top - 38),
            left: Math.min(window.innerWidth - 140, Math.max(12, rect.left)),
        });
    };

    const insertSelectionQuote = () => {
        if (!selectionQuote) return;

        const safeAuthor = selectionQuote.author.replace(/"/g, "'");
        const tag =
            selectionQuote.source === 'comment' && selectionQuote.id
                ? `[quote source="comment" id="${selectionQuote.id}" author="${safeAuthor}"]${selectionQuote.text}[/quote]`
                : `[quote source="submission" author="${safeAuthor}"]${selectionQuote.text}[/quote]`;

        setCommentDraft((prev) =>
            prev.trim() ? `${prev}\n${tag}\n` : `${tag}\n`,
        );
        setSelectionQuote(null);
        window.getSelection()?.removeAllRanges();

        formSectionRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
        });
        requestAnimationFrame(() => {
            commentTextareaRef.current?.focus();
        });
    };

    const handleFloatingScrollClick = () => {
        const el = modalScrollRef.current;
        if (!el) return;
        if (scrollDirection === 'down') {
            el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
        } else {
            el.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    return (
        <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
                if (e.target === e.currentTarget) {
                    onClose();
                }
            }}
            className="fixed inset-0 z-40 flex items-center justify-center bg-[#17181575] p-2 sm:p-4"
        >
            {canScrollModal && !loading && detail && (
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        handleFloatingScrollClick();
                    }}
                    aria-label={
                        scrollDirection === 'down'
                            ? 'Прокрутить вниз'
                            : 'Прокрутить наверх'
                    }
                    className="fixed right-4 bottom-4 z-50 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#cfcdc6] bg-white text-[#20211f] opacity-50 shadow-[0_4px_16px_#1718151f] transition-opacity duration-200 hover:opacity-100 sm:right-8 sm:bottom-8 sm:h-11 sm:w-11"
                >
                    {scrollDirection === 'down' ? (
                        <ArrowDown className="h-5 w-5" />
                    ) : (
                        <ArrowUp className="h-5 w-5" />
                    )}
                </button>
            )}

            {selectionQuote && user && (
                <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={insertSelectionQuote}
                    style={{
                        top: `${selectionQuote.top}px`,
                        left: `${selectionQuote.left}px`,
                    }}
                    className="fixed z-50 cursor-pointer rounded-[6px] border border-[#20211f] bg-[#20211f] px-2.5 py-1 text-[12px] font-medium text-white shadow-md hover:bg-[#3b3c39]"
                >
                    Цитировать
                </button>
            )}

            <div
                ref={modalScrollRef}
                onScroll={updateScrollIndicator}
                onMouseUp={handleTextMouseUp}
                className="relative max-h-[92vh] w-full overflow-x-hidden overflow-y-auto rounded-[12px] border border-[#e2e0da] bg-white p-4 shadow-[0_12px_32px_#1718151a] sm:max-h-[90vh] sm:w-[min(700px,100%)] sm:p-6"
            >
                {loading || !detail ? (
                    <div className="relative py-10 text-center text-[14px] text-[#777972]">
                        <button
                            type="button"
                            aria-label="Закрыть окно"
                            onClick={onClose}
                            className="absolute top-0 right-0 cursor-pointer border-0 bg-transparent px-1.5 py-0.5 text-[20px] leading-none text-[#777972] hover:text-[#20211f]"
                        >
                            ×
                        </button>
                        Загрузка обращения...
                    </div>
                ) : (
                    <>
                        <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#777972]">
                            <span className="rounded-[5px] border border-[#e2e0da] px-[7px] py-[3px] text-[11px] font-medium text-[#555751]">
                                {detail.type_label}
                            </span>
                            <span>·</span>
                            <span>{detail.category?.name ?? 'Прочее'}</span>
                            <span>·</span>
                            <span>№{detail.id}</span>
                            <span className="text-[#555751]">
                                {detail.author_display}
                            </span>
                            <span
                                className={`ml-auto rounded-[5px] px-[7px] py-[3px] text-[11px] font-medium ${STATUS_BADGE_CLASSES[detail.status]}`}
                            >
                                {detail.status_label}
                            </span>
                            <button
                                type="button"
                                aria-label="Закрыть окно"
                                onClick={onClose}
                                className="cursor-pointer border-0 bg-transparent px-1 py-0.5 text-[20px] leading-none text-[#777972] transition-colors hover:text-[#20211f]"
                            >
                                ×
                            </button>
                        </div>

                        <h2 className="mt-3.5 mb-2 text-[18px] leading-7 font-semibold break-words text-[#20211f] sm:text-[20px]">
                            {detail.title}
                        </h2>

                        <div
                            id="submission-content"
                            data-quote-source="submission"
                            data-quote-author={detail.author_display}
                            className={`mb-4 rounded-[8px] p-1 text-[14px] leading-[22px] break-words text-[#555751] transition-colors duration-500 ${
                                highlightedTarget === 'submission-content'
                                    ? 'bg-[#ece8da] ring-2 ring-[#20211f]/25'
                                    : ''
                            }`}
                        >
                            <BBCodeText
                                text={detail.content}
                                onQuoteClick={handleQuoteClick}
                            />
                        </div>

                        {(detail.pros || detail.cons) && (
                            <div className="mb-4 grid gap-2 sm:grid-cols-2">
                                {detail.pros && (
                                    <div className="rounded-[8px] border border-[#e2e0da] bg-[#f7f6f3] p-3 text-[12px] leading-[18px] text-[#555751]">
                                        <span className="mb-1 block font-semibold text-[#20211f]">
                                            Плюсы идеи
                                        </span>
                                        {detail.pros}
                                    </div>
                                )}
                                {detail.cons && (
                                    <div className="rounded-[8px] border border-[#e2e0da] bg-[#f7f6f3] p-3 text-[12px] leading-[18px] text-[#555751]">
                                        <span className="mb-1 block font-semibold text-[#20211f]">
                                            Возможные минусы
                                        </span>
                                        {detail.cons}
                                    </div>
                                )}
                            </div>
                        )}

                        {(detail.evidence ||
                            detail.evidence_files.length > 0) && (
                            <div className="mb-4 rounded-[8px] border border-[#e2e0da] bg-[#f6f6f3] p-3 text-[12px] leading-[19px] text-[#555751]">
                                <span className="mb-1 block font-semibold text-[#20211f]">
                                    {detail.type === 'complaint'
                                        ? 'Доказательства (видны автору и верху)'
                                        : 'Прикреплённые файлы'}
                                </span>
                                {detail.evidence && (
                                    <p className="whitespace-pre-line">
                                        {detail.evidence}
                                    </p>
                                )}
                                {detail.evidence_files.length > 0 && (
                                    <ul className="mt-2.5 grid gap-3">
                                        {detail.evidence_files.map((file) => {
                                            const isImg =
                                                file.mime_type.startsWith(
                                                    'image/',
                                                ) ||
                                                /\.(png|jpe?g|webp|gif)$/i.test(
                                                    file.name,
                                                );

                                            return (
                                                <li
                                                    key={file.index}
                                                    className="space-y-1"
                                                >
                                                    {isImg ? (
                                                        <>
                                                            <a
                                                                href={file.url}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="block w-fit max-w-full"
                                                            >
                                                                <img
                                                                    src={
                                                                        file.url
                                                                    }
                                                                    alt={
                                                                        file.name
                                                                    }
                                                                    loading="lazy"
                                                                    onLoad={
                                                                        updateScrollIndicator
                                                                    }
                                                                    className="max-h-[340px] max-w-full rounded-[6px] border border-[#e2e0da] bg-white object-contain"
                                                                />
                                                            </a>
                                                            <a
                                                                href={file.url}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="inline-flex items-center gap-1.5 text-[11px] break-all text-[#555751] underline underline-offset-2 hover:text-[#20211f]"
                                                            >
                                                                {file.name}
                                                            </a>
                                                        </>
                                                    ) : (
                                                        <a
                                                            href={file.url}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1.5 break-all text-[#20211f] underline underline-offset-2"
                                                        >
                                                            Файл: {file.name}
                                                        </a>
                                                    )}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </div>
                        )}

                        {detail.type === 'complaint' &&
                            !detail.can_view_evidence &&
                            detail.has_evidence && (
                                <p className="mb-4 text-[12px] text-[#777972]">
                                    К жалобе приложены доказательства (доступны
                                    только верху).
                                </p>
                            )}

                        <div className="flex flex-wrap items-center gap-2 border-t border-[#eeede9] pt-3 text-[12px] text-[#777972]">
                            <button
                                type="button"
                                onClick={() => onToggleReaction(detail.id, 1)}
                                className={`inline-flex min-h-[30px] cursor-pointer items-center rounded-[6px] border px-2.5 py-1 text-[12px] ${
                                    detail.user_reaction === 1
                                        ? 'border-[#20211f] bg-[#f0efeb] font-medium text-[#20211f]'
                                        : 'border-[#e2e0da] bg-white text-[#555751] hover:bg-[#f0efeb]'
                                }`}
                            >
                                ＋ {detail.positive_count}
                            </button>
                            <button
                                type="button"
                                onClick={() => onToggleReaction(detail.id, -1)}
                                className={`inline-flex min-h-[30px] cursor-pointer items-center rounded-[6px] border px-2.5 py-1 text-[12px] ${
                                    detail.user_reaction === -1
                                        ? 'border-[#20211f] bg-[#f0efeb] font-medium text-[#20211f]'
                                        : 'border-[#e2e0da] bg-white text-[#555751] hover:bg-[#f0efeb]'
                                }`}
                            >
                                − {detail.negative_count}
                            </button>
                            <span>· {detail.created_at_formatted}</span>
                            {user && (
                                <select
                                    aria-label="Уведомления об обращении"
                                    value={detail.notify_mode ?? 'off'}
                                    onChange={(e) =>
                                        onChangeSubscription(
                                            detail.id,
                                            e.target.value as NotifyMode,
                                        )
                                    }
                                    className="min-h-[28px] cursor-pointer rounded-[6px] border border-[#e2e0da] bg-[#fcfcfb] px-2 py-0.5 text-[11px] text-[#555751] hover:bg-[#f0efeb]"
                                >
                                    <option value="off">Уведомления: выкл</option>
                                    <option value="all">Уведомления: все</option>
                                    <option value="official">
                                        Уведомления: только верх
                                    </option>
                                </select>
                            )}
                            <button
                                type="button"
                                onClick={() =>
                                    onReport({
                                        type: 'submission',
                                        id: detail.id,
                                    })
                                }
                                className="ml-auto cursor-pointer text-[12px] text-[#777972] hover:text-[#20211f] hover:underline"
                            >
                                Пожаловаться
                            </button>
                        </div>

                        <div className="mt-5 border-t border-[#e2e0da] pt-4">
                            <h3 className="mb-2.5 text-[13px] font-semibold text-[#20211f]">
                                История статусов
                            </h3>
                            <ol className="relative ml-1 border-l border-[#d4d2cc] pl-4">
                                {detail.status_history.map((entry) => (
                                    <li
                                        key={entry.id}
                                        className="relative flex flex-wrap items-baseline justify-between gap-2 pb-2.5 text-[12px] text-[#555751] last:pb-0"
                                    >
                                        <span className="absolute top-[5px] -left-[20px] h-[7px] w-[7px] rounded-full bg-[#555751]" />
                                        <span>
                                            <b>{entry.new_status_label}</b>
                                            {entry.reason &&
                                                ` — ${entry.reason}`}
                                        </span>
                                        <time className="text-[#777972]">
                                            {entry.created_at_formatted}
                                        </time>
                                    </li>
                                ))}
                            </ol>
                        </div>

                        <div className="mt-5 border-t border-[#e2e0da] pt-4">
                            <div className="mb-2.5 flex items-center justify-between gap-2">
                                <h3 className="text-[14px] font-semibold text-[#20211f]">
                                    Комментарии ({detail.comments.length})
                                </h3>
                            </div>

                            {detailsLoading ? (
                                <p className="py-3 text-[13px] text-[#777972]">
                                    Загрузка комментариев...
                                </p>
                            ) : detailsError ? (
                                <div className="mb-3 flex flex-wrap items-center gap-3 rounded-[8px] border border-[#e2e0da] bg-[#f7f6f3] px-3.5 py-2.5 text-[13px] text-[#555751]">
                                    <span>
                                        Не удалось загрузить комментарии и
                                        вложения.
                                    </span>
                                    {onRetry && (
                                        <button
                                            type="button"
                                            onClick={onRetry}
                                            className="cursor-pointer rounded-[6px] border border-[#20211f] bg-white px-2.5 py-1 text-[12px] font-medium text-[#20211f] hover:bg-[#f0efeb]"
                                        >
                                            Повторить
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <CommentList
                                    comments={detail.comments}
                                    canReply={
                                        user !== null &&
                                        (detail.discussion_open || isModerator)
                                    }
                                    expandedBranches={expandedBranches}
                                    highlightedTarget={highlightedTarget}
                                    onToggleBranch={(id, expand) =>
                                        setExpandedBranches((prev) => ({
                                            ...prev,
                                            [id]: expand,
                                        }))
                                    }
                                    onReply={(comment) => {
                                        setReplyTo(comment);
                                        formSectionRef.current?.scrollIntoView({
                                            behavior: 'smooth',
                                            block: 'center',
                                        });
                                        requestAnimationFrame(() =>
                                            commentTextareaRef.current?.focus(),
                                        );
                                    }}
                                    onReport={onReport}
                                    onQuoteClick={handleQuoteClick}
                                    onCommentUpdated={(updated) =>
                                        onCommentUpdated(detail.id, updated)
                                    }
                                />
                            )}

                            <div ref={formSectionRef}>
                                <CommentForm
                                    submissionId={detail.id}
                                    parentId={replyTo?.id ?? null}
                                    replyToAuthor={
                                        replyTo?.author_display ?? null
                                    }
                                    user={user}
                                    discussionOpen={detail.discussion_open}
                                    content={commentDraft}
                                    onContentChange={setCommentDraft}
                                    textareaRef={commentTextareaRef}
                                    onCancelReply={() => setReplyTo(null)}
                                    onCommentCreated={(created) => {
                                        if (created.parent_id) {
                                            setExpandedBranches((prev) => ({
                                                ...prev,
                                                [created.parent_id!]: true,
                                            }));
                                        }
                                        setReplyTo(null);
                                        onCommentCreated(detail.id, created);
                                    }}
                                />
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
