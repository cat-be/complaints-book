import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { apiJson, ApiRequestError } from '@/lib/api';
import { BBCodeText } from '@/lib/bbcode';
import type { QuoteJumpTarget } from '@/lib/bbcode';
import type { CommentItem, ReportTarget } from '@/types/kzhip';

type Props = {
    comments: CommentItem[];
    canReply: boolean;
    expandedBranches: Record<number, boolean>;
    highlightedTarget: string | null;
    onToggleBranch: (commentId: number, expand: boolean) => void;
    onReply: (comment: CommentItem) => void;
    onReport: (target: ReportTarget) => void;
    onQuoteClick: (target: QuoteJumpTarget) => void;
    onCommentUpdated: (comment: CommentItem) => void;
};

type CommentNode = CommentItem & {
    children: CommentNode[];
    descendantsCount: number;
};

function buildTree(items: CommentItem[]): CommentNode[] {
    const map = new Map<number, CommentNode>();
    const roots: CommentNode[] = [];

    for (const item of items) {
        map.set(item.id, { ...item, children: [], descendantsCount: 0 });
    }

    for (const node of map.values()) {
        if (node.parent_id !== null && map.has(node.parent_id)) {
            map.get(node.parent_id)!.children.push(node);
        } else {
            roots.push(node);
        }
    }

    const computeDescendants = (node: CommentNode): number => {
        let total = 0;
        for (const child of node.children) {
            total += 1 + computeDescendants(child);
        }
        node.descendantsCount = total;
        return total;
    };

    for (const root of roots) {
        computeDescendants(root);
    }

    return roots;
}

export function CommentList({
    comments,
    canReply,
    expandedBranches,
    highlightedTarget,
    onToggleBranch,
    onReply,
    onReport,
    onQuoteClick,
    onCommentUpdated,
}: Props) {
    const [editingId, setEditingId] = useState<number | null>(null);
    const [editText, setEditText] = useState('');
    const [editError, setEditError] = useState<string | null>(null);
    const [deletingId, setDeletingId] = useState<number | null>(null);
    const [deleteReason, setDeleteReason] = useState('');
    const [busy, setBusy] = useState(false);

    const tree = useMemo(() => buildTree(comments), [comments]);

    if (comments.length === 0) {
        return (
            <p className="text-[13px] text-[#777972]">
                Пока никто не прокомментировал. Начните обсуждение.
            </p>
        );
    }

    const submitEdit = async (commentId: number) => {
        setBusy(true);
        setEditError(null);

        try {
            const result = await apiJson<{
                message: string;
                comment: CommentItem;
            }>(`/comments/${commentId}`, 'PATCH', { content: editText });

            setEditingId(null);
            setEditText('');
            onCommentUpdated(result.comment);
            toast.success(result.message);
        } catch (err) {
            if (err instanceof ApiRequestError) {
                setEditError(err.errors.content?.[0] ?? err.message);
            } else {
                setEditError('Не удалось сохранить комментарий.');
            }
        } finally {
            setBusy(false);
        }
    };

    const submitDelete = async (commentId: number) => {
        if (deleteReason.trim().length < 3) {
            toast.error('Укажите причину удаления (минимум 3 символа).');
            return;
        }

        setBusy(true);

        try {
            const result = await apiJson<{
                message: string;
                comment: CommentItem;
            }>(`/comments/${commentId}`, 'DELETE', {
                reason: deleteReason.trim(),
            });

            setDeletingId(null);
            setDeleteReason('');
            onCommentUpdated(result.comment);
            toast.success(result.message);
        } catch (err) {
            if (err instanceof ApiRequestError) {
                toast.error(err.errors.reason?.[0] ?? err.message);
            } else {
                toast.error('Не удалось удалить комментарий.');
            }
        } finally {
            setBusy(false);
        }
    };

    const renderNode = (node: CommentNode, depth: number) => {
        const isEditing = editingId === node.id;
        const isDeleting = deletingId === node.id;
        const isHighlighted = highlightedTarget === `comment-${node.id}`;
        const hasLongBranch = node.descendantsCount > 3;
        const isExpanded =
            expandedBranches[node.id] !== undefined
                ? expandedBranches[node.id]
                : !hasLongBranch;

        return (
            <div
                key={node.id}
                className={
                    depth > 0
                        ? 'ml-2.5 border-l border-[#e2e0da] pl-2.5 sm:ml-4 sm:pl-3'
                        : ''
                }
            >
                <div
                    id={`comment-${node.id}`}
                    data-quote-source="comment"
                    data-quote-id={node.id}
                    data-quote-author={node.author_display ?? 'Участник'}
                    className={`my-2 rounded-[8px] border p-3 text-[13px] leading-5 break-words transition-colors duration-500 ${
                        isHighlighted
                            ? 'border-[#20211f] bg-[#ece8da] ring-2 ring-[#20211f]/25'
                            : node.is_official
                              ? 'border-[#20211f] bg-[#f6f6f3]'
                              : 'border-[#e2e0da] bg-[#fcfcfb]'
                    }`}
                >
                    <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#777972]">
                        {node.is_official && (
                            <span className="rounded-[4px] bg-[#20211f] px-1.5 py-0.5 text-[10px] font-medium text-white">
                                Официальный ответ
                            </span>
                        )}
                        <span className="font-medium text-[#555751]">
                            {node.is_deleted
                                ? 'Удалён'
                                : (node.author_display ?? 'Участник')}
                        </span>
                        <span>·</span>
                        <span>{node.created_at_formatted}</span>
                        {node.edited_at_formatted && !node.is_deleted && (
                            <span className="text-[#777972]">(изменён)</span>
                        )}
                    </div>

                    {isEditing ? (
                        <div className="space-y-2">
                            <textarea
                                value={editText}
                                onChange={(e) => setEditText(e.target.value)}
                                className="min-h-[72px] w-full resize-y rounded-[6px] border border-[#e2e0da] bg-white p-2 text-[13px] text-[#20211f]"
                            />
                            {editError && (
                                <p className="text-xs text-[#9b4d42]">
                                    {editError}
                                </p>
                            )}
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setEditingId(null);
                                        setEditError(null);
                                    }}
                                    className="cursor-pointer rounded-[6px] border border-[#e2e0da] bg-white px-2.5 py-1 text-[12px] text-[#20211f]"
                                >
                                    Отмена
                                </button>
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void submitEdit(node.id)}
                                    className="cursor-pointer rounded-[6px] bg-[#20211f] px-2.5 py-1 text-[12px] font-medium text-white disabled:opacity-60"
                                >
                                    Сохранить
                                </button>
                            </div>
                        </div>
                    ) : node.is_deleted ? (
                        <p className="italic text-[#777972]">{node.content}</p>
                    ) : (
                        <BBCodeText
                            text={node.content}
                            onQuoteClick={onQuoteClick}
                            className="text-[#20211f]"
                        />
                    )}

                    {node.is_deleted && node.deletion_reason && (
                        <p className="mt-1 text-[11px] text-[#777972]">
                            Причина: {node.deletion_reason}
                        </p>
                    )}

                    {!node.is_deleted && !isEditing && (
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-[#777972]">
                            {canReply && (
                                <button
                                    type="button"
                                    onClick={() => onReply(node)}
                                    className="cursor-pointer hover:text-[#20211f]"
                                >
                                    Ответить
                                </button>
                            )}
                            {node.can_edit && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setEditingId(node.id);
                                        setEditText(node.content);
                                        setEditError(null);
                                    }}
                                    className="cursor-pointer hover:text-[#20211f]"
                                >
                                    Редактировать
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() =>
                                    onReport({ type: 'comment', id: node.id })
                                }
                                className="cursor-pointer hover:text-[#20211f]"
                            >
                                Пожаловаться
                            </button>
                            {node.can_delete && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setDeletingId(node.id);
                                        setDeleteReason('');
                                    }}
                                    className="ml-auto cursor-pointer text-[#9b4d42] hover:underline"
                                >
                                    Удалить
                                </button>
                            )}
                        </div>
                    )}

                    {isDeleting && (
                        <div className="mt-2.5 space-y-2 rounded-[6px] border border-[#e2e0da] bg-white p-2.5">
                            <input
                                type="text"
                                value={deleteReason}
                                onChange={(e) =>
                                    setDeleteReason(e.target.value)
                                }
                                placeholder="Укажите причину удаления..."
                                className="h-8 w-full rounded-[6px] border border-[#e2e0da] px-2.5 text-[12px] text-[#20211f]"
                            />
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setDeletingId(null)}
                                    className="cursor-pointer rounded-[6px] border border-[#e2e0da] px-2.5 py-1 text-[11px] text-[#555751]"
                                >
                                    Отмена
                                </button>
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void submitDelete(node.id)}
                                    className="cursor-pointer rounded-[6px] bg-[#9b4d42] px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-60"
                                >
                                    Подтвердить удаление
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {node.children.length > 0 && (
                    <div>
                        {hasLongBranch && (
                            <button
                                type="button"
                                onClick={() =>
                                    onToggleBranch(node.id, !isExpanded)
                                }
                                className="mb-1 ml-4 cursor-pointer rounded-[6px] border border-[#e2e0da] bg-[#f7f6f3] px-2.5 py-1 text-[11px] font-medium text-[#555751] hover:bg-[#f0efeb] hover:text-[#20211f]"
                            >
                                {isExpanded
                                    ? `Скрыть ответы (${node.descendantsCount})`
                                    : `Показать ответы (${node.descendantsCount})`}
                            </button>
                        )}

                        {isExpanded &&
                            node.children.map((child) =>
                                renderNode(child, depth + 1),
                            )}
                    </div>
                )}
            </div>
        );
    };

    return <div>{tree.map((node) => renderNode(node, 0))}</div>;
}
