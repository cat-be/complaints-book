import { SubmissionCard } from '@/components/kzhip/SubmissionCard';
import type { NotifyMode, ReportTarget, SubmissionItem } from '@/types/kzhip';

type Props = {
    submissions: SubmissionItem[];
    hasActiveFilters: boolean;
    isAuthenticated: boolean;
    onOpenDetail: (submissionId: number) => void;
    onToggleReaction: (submissionId: number, value: -1 | 1) => void;
    onChangeSubscription: (submissionId: number, mode: NotifyMode) => void;
    onReport: (target: ReportTarget) => void;
};

export function SubmissionList({
    submissions,
    hasActiveFilters,
    isAuthenticated,
    onOpenDetail,
    onToggleReaction,
    onChangeSubscription,
    onReport,
}: Props) {
    if (submissions.length === 0) {
        return (
            <div className="rounded-[12px] border border-[#e2e0da] bg-white p-10 text-center text-[14px] text-[#777972] shadow-[0_1px_2px_#20211f0a]">
                {hasActiveFilters
                    ? 'В этом разделе пока нет обращений.'
                    : 'В книге обращений пока нет записей.'}
            </div>
        );
    }

    return (
        <div className="grid gap-2">
            {submissions.map((submission) => (
                <SubmissionCard
                    key={submission.id}
                    submission={submission}
                    isAuthenticated={isAuthenticated}
                    onOpenDetail={onOpenDetail}
                    onToggleReaction={onToggleReaction}
                    onChangeSubscription={onChangeSubscription}
                    onReport={onReport}
                />
            ))}
        </div>
    );
}
