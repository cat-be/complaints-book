import { useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'sonner';
import { apiJson, ApiRequestError } from '@/lib/api';
import type { ReportTarget } from '@/types/kzhip';

type Props = {
    target: ReportTarget | null;
    onClose: () => void;
};

export function ReportModal({ target, onClose }: Props) {
    const [reason, setReason] = useState('');
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    if (!target) {
        return null;
    }

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (processing) return;

        setProcessing(true);
        setError(null);

        try {
            const res = await apiJson<{ message?: string }>('/reports', 'POST', {
                reportable_type: target.type,
                reportable_id: target.id,
                reason,
            });

            setReason('');
            toast.success(res.message || 'Жалоба отправлена.');
            onClose();
        } catch (err) {
            if (err instanceof ApiRequestError) {
                setError(err.errors.reason?.[0] ?? err.message);
            } else {
                setError('Не удалось отправить жалобу.');
            }
        } finally {
            setProcessing(false);
        }
    };

    const handleClose = () => {
        setError(null);
        onClose();
    };

    return (
        <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
                if (e.target === e.currentTarget) {
                    handleClose();
                }
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#17181575] p-4"
        >
            <div className="w-[min(460px,100%)] rounded-[12px] border border-[#e2e0da] bg-white p-6 shadow-[0_12px_32px_#1718151a]">
                <h2 className="mb-1 text-[20px] font-semibold text-[#20211f]">
                    Пожаловаться на нарушение
                </h2>
                <p className="mb-4 text-[12px] leading-[18px] text-[#777972]">
                    Ваша жалоба конфиденциальна — о ней узнает только верх.
                    Используйте её только при нарушении{' '}
                    <a
                        href="https://catwar.net/about?id=1"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#20211f] underline underline-offset-2"
                    >
                        правил сайта
                    </a>{' '}
                    или КЖиПа.
                </p>

                <form onSubmit={handleSubmit}>
                    <label className="grid gap-2 text-[13px] font-medium text-[#555751]">
                        Причина жалобы
                        <textarea
                            required
                            minLength={5}
                            maxLength={1000}
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder="Укажите, какое правило нарушено..."
                            className="min-h-[100px] w-full resize-y rounded-[8px] border border-[#e2e0da] bg-white px-3 py-2 text-[13px] font-normal text-[#20211f] placeholder:text-[#777972]"
                        />
                        {error && (
                            <span className="text-xs font-normal text-[#9b4d42]">
                                {error}
                            </span>
                        )}
                    </label>

                    <div className="mt-4 flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={handleClose}
                            className="min-h-9 cursor-pointer rounded-[8px] border border-[#e2e0da] bg-white px-3.5 py-1.5 text-[13px] font-medium text-[#20211f] hover:bg-[#f0efeb]"
                        >
                            Отмена
                        </button>
                        <button
                            type="submit"
                            disabled={processing}
                            className="min-h-9 cursor-pointer rounded-[8px] border border-[#20211f] bg-[#20211f] px-3.5 py-1.5 text-[13px] font-medium text-white hover:bg-[#3b3c39] disabled:opacity-60"
                        >
                            {processing ? 'Отправка...' : 'Отправить жалобу'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
