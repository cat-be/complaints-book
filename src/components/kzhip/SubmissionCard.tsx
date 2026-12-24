import { BBCodeText } from '@/lib/bbcode';
import type {
    NotifyMode,
    ReportTarget,
    SubmissionItem,
    SubmissionStatus,
} from '@/types/kzhip';

type Props = {
    submission: SubmissionItem;
    isAuthenticated: boolean;
    onOpenDetail: (submissionId: number) => void;
    onToggleReaction: (submissionId: number, value: -1 | 1) => void;
    onChangeSubscription: (submissionId: number, mode: NotifyMode) => void;
    onReport: (target: ReportTarget) => void;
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

export function SubmissionCard({
    submission,
    isAuthenticated,
    onOpenDetail,
    onToggleReaction,
    onChangeSubscription,
    onReport,
}: Props) {
    return (
        <article
            onClick={(e) => {
                const target = e.target as HTMLElement;
                if (
                    target.closest(
                        'button, a, select, input, textarea, label',
                    )
                ) {
                    return;
                }
                if (window.getSelection()?.toString().trim()) {
                    return;
                }
                onOpenDetail(submission.id);
            }}
            className="cursor-pointer rounded-[12px] border border-[#e2e0da] bg-white p-3.5 shadow-[0_1px_2px_#20211f0a] transition-colors hover:border-[#cfcdc6] sm:p-5"
        >
            <div className="flex min-h-5 flex-wrap items-center gap-1.5 text-[12px] leading-4 text-[#777972] sm:gap-2">
                <span className="rounded-[5px] border border-[#e2e0da] bg-transparent px-[7px] py-[3px] text-[11px] leading-4 font-medium text-[#555751]">
                    {submission.type_label}
                </span>
                <span>·</span>
                <span>{submission.category?.name ?? 'Прочее'}</span>
                <span>·</span>
                <span>№{submission.id}</span>
                <span className="text-[#555751]">
                    {submission.author_display}
                </span>
                <span
                    className={`ml-auto rounded-[5px] px-[7px] py-[3px] text-[11px] leading-4 font-medium ${STATUS_BADGE_CLASSES[submission.status]}`}
                >
                    {submission.status_label}
                </span>
            </div>

            <h2 className="mt-3 mb-1.5 text-[17px] leading-6 font-semibold break-words text-[#20211f] sm:text-[18px]">
                {submission.title}
            </h2>

            <div className="mb-4 text-[14px] leading-[21px] break-words text-[#555751]">
                <BBCodeText text={submission.content} />
            </div>

            {(submission.pros || submission.cons) && (
                <div className="mb-4 grid gap-2 sm:grid-cols-2">
                    {submission.pros && (
                        <div className="rounded-[6px] border border-[#e2e0da] bg-[#f7f6f3] px-3 py-2 text-[12px] leading-[18px] text-[#555751]">
                            <span className="mb-0.5 block font-medium text-[#20211f]">
                                Плюсы идеи
                            </span>
                            {submission.pros}
                        </div>
                    )}
                    {submission.cons && (
                        <div className="rounded-[6px] border border-[#e2e0da] bg-[#f7f6f3] px-3 py-2 text-[12px] leading-[18px] text-[#555751]">
                            <span className="mb-0.5 block font-medium text-[#20211f]">
                                Возможные минусы
                            </span>
                            {submission.cons}
                        </div>
                    )}
                </div>
            )}

            <div className="flex min-h-9 flex-wrap items-center gap-2 border-t border-[#eeede9] pt-3 text-[12px] text-[#777972]">
                <div className="mr-1 flex items-center gap-1">
                    <button
                        type="button"
                        onClick={() => onToggleReaction(submission.id, 1)}
                        className={`inline-flex min-h-[30px] cursor-pointer items-center rounded-[6px] border px-2.5 py-1 text-[12px] transition-colors ${
                            submission.user_reaction === 1
                                ? 'border-[#20211f] bg-[#f0efeb] font-medium text-[#20211f]'
                                : 'border-[#e2e0da] bg-white text-[#555751] hover:bg-[#f0efeb]'
                        }`}
                    >
                        ＋ {submission.positive_count}
                    </button>
                    <button
                        type="button"
                        onClick={() => onToggleReaction(submission.id, -1)}
                        className={`inline-flex min-h-[30px] cursor-pointer items-center rounded-[6px] border px-2.5 py-1 text-[12px] transition-colors ${
                            submission.user_reaction === -1
                                ? 'border-[#20211f] bg-[#f0efeb] font-medium text-[#20211f]'
                                : 'border-[#e2e0da] bg-white text-[#555751] hover:bg-[#f0efeb]'
                        }`}
                    >
                        − {submission.negative_count}
                    </button>
                </div>

                <span>Создано {submission.created_at_formatted}</span>

                {isAuthenticated && (
                    <select
                        aria-label="Уведомления об обращении"
                        value={submission.notify_mode ?? 'off'}
                        onChange={(e) =>
                            onChangeSubscription(
                                submission.id,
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
                        onReport({ type: 'submission', id: submission.id })
                    }
                    className="cursor-pointer px-1.5 py-1 text-[12px] text-[#777972] hover:text-[#20211f] hover:underline"
                >
                    Пожаловаться
                </button>

                <button
                    type="button"
                    onClick={() => onOpenDetail(submission.id)}
                    className="ml-auto min-h-8 cursor-pointer py-1 pl-2 text-[12px] font-medium text-[#20211f] hover:underline"
                >
                    Обсудить · {submission.comments_count} →
                </button>
            </div>
        </article>
    );
}
