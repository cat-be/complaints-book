import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'sonner';
import { BBCodeToolbar } from '@/components/kzhip/BBCodeToolbar';
import { apiJson, ApiRequestError } from '@/lib/api';
import { BBCodeText } from '@/lib/bbcode';
import type { User } from '@/types';
import type { CommentItem } from '@/types/kzhip';

type Props = {
    submissionId: number;
    parentId?: number | null;
    replyToAuthor?: string | null;
    user: User | null;
    discussionOpen: boolean;
    content: string;
    onContentChange: (value: string) => void;
    textareaRef: React.RefObject<HTMLTextAreaElement | null>;
    onCancelReply?: () => void;
    onCommentCreated: (comment: CommentItem) => void;
};

export function CommentForm({
    submissionId,
    parentId = null,
    replyToAuthor = null,
    user,
    discussionOpen,
    content,
    onContentChange,
    textareaRef,
    onCancelReply,
    onCommentCreated,
}: Props) {
    const isModerator =
        user?.role === 'coauthor' || user?.role === 'admin';
    const [isOfficial, setIsOfficial] = useState(false);
    const [showPreview, setShowPreview] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const fallbackRef = useRef<HTMLTextAreaElement | null>(null);
    const activeRef = textareaRef ?? fallbackRef;

    if (!user) {
        return (
            <p className="rounded-[8px] border border-[#e2e0da] bg-[#f7f6f3] px-3.5 py-2.5 text-[12px] text-[#555751]">
                Войдите в аккаунт, чтобы оставлять комментарии.
            </p>
        );
    }

    if (!discussionOpen && !isModerator) {
        return (
            <p className="rounded-[8px] border border-[#e2e0da] bg-[#f7f6f3] px-3.5 py-2.5 text-[12px] text-[#555751]">
                Обсуждение этого обращения закрыто.
            </p>
        );
    }

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (processing) return;

        setProcessing(true);
        setError(null);

        try {
            const result = await apiJson<{
                message: string;
                comment: CommentItem;
            }>(`/submissions/${submissionId}/comments`, 'POST', {
                content,
                parent_id: parentId,
                is_official: isOfficial,
            });

            onContentChange('');
            setIsOfficial(false);
            setShowPreview(false);
            onCommentCreated(result.comment);
            toast.success(result.message);
        } catch (err) {
            if (err instanceof ApiRequestError) {
                setError(err.errors.content?.[0] ?? err.message);
            } else {
                setError('Не удалось отправить комментарий.');
            }
        } finally {
            setProcessing(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="mt-4">
            {parentId !== null && (
                <div className="mb-2 flex items-center justify-between rounded-[6px] bg-[#f0efeb] px-3 py-1.5 text-[12px] text-[#555751]">
                    <span>
                        Ответ для <b>{replyToAuthor ?? 'участника'}</b>
                    </span>
                    {onCancelReply && (
                        <button
                            type="button"
                            onClick={onCancelReply}
                            className="cursor-pointer text-[#20211f] hover:underline"
                        >
                            Отмена
                        </button>
                    )}
                </div>
            )}

            <div className="mb-1.5 text-[13px] font-medium text-[#555751]">
                Ваш комментарий (от имени {user.nickname})
            </div>

            <BBCodeToolbar
                textareaRef={activeRef}
                value={content}
                onChange={onContentChange}
            />

            <textarea
                ref={activeRef}
                required
                maxLength={10000}
                value={content}
                onChange={(e) => onContentChange(e.target.value)}
                placeholder="Введите комментарий"
                className="min-h-[96px] w-full resize-y rounded-b-[8px] border border-[#e2e0da] bg-white px-3 py-2 text-[13px] leading-5 font-normal text-[#20211f] placeholder:text-[#777972] focus:outline-none"
            />

            {error && (
                <p className="mt-1 text-xs font-normal text-[#9b4d42]">
                    {error}
                </p>
            )}

            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div className="flex flex-col gap-1">
                    {isModerator && (
                        <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[#555751]">
                            <input
                                type="checkbox"
                                checked={isOfficial}
                                onChange={(e) =>
                                    setIsOfficial(e.target.checked)
                                }
                                className="h-4 w-4 rounded-[4px] border-[#cfcdc6]"
                            />
                            <span>Официальный ответ</span>
                        </label>
                    )}
                    <span className="text-[11px] text-[#777972]">
                        Пожалуйста, соблюдайте{' '}
                        <a
                            href="https://catwar.net/about?id=1"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#20211f] underline underline-offset-2"
                        >
                            правила сайта
                        </a>{' '}
                        и КЖиПа!
                    </span>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setShowPreview((v) => !v)}
                        className="min-h-9 cursor-pointer rounded-[8px] border border-[#e2e0da] bg-white px-3.5 py-1.5 text-[13px] font-medium text-[#20211f] hover:bg-[#f0efeb]"
                    >
                        Предпросмотр
                    </button>

                    <button
                        type="submit"
                        disabled={processing}
                        className="min-h-9 cursor-pointer rounded-[8px] border border-[#20211f] bg-[#20211f] px-4 py-1.5 text-[13px] font-medium text-white hover:bg-[#3b3c39] disabled:opacity-60"
                    >
                        {processing ? 'Отправка...' : 'Отправить'}
                    </button>
                </div>
            </div>

            {showPreview && (
                <div className="mt-3 rounded-[8px] border border-[#e2e0da] bg-[#f7f6f3] p-3">
                    <button
                        type="button"
                        onClick={() => setShowPreview(false)}
                        className="mb-2 cursor-pointer text-[12px] text-[#555751] underline underline-offset-2 hover:text-[#20211f]"
                    >
                        Скрыть предпросмотр
                    </button>
                    <div className="rounded-[6px] border border-[#e2e0da] bg-white px-3 py-2.5 text-[13px] leading-5 text-[#20211f]">
                        {content.trim() ? (
                            <BBCodeText text={content} />
                        ) : (
                            <span className="text-[#777972]">
                                Введите текст комментария для предпросмотра.
                            </span>
                        )}
                    </div>
                </div>
            )}
        </form>
    );
}
