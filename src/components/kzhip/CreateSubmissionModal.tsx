import { useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { toast } from 'sonner';
import { apiFormData, ApiRequestError } from '@/lib/api';
import type { User } from '@/types';
import type { CategoryItem, SubmissionType } from '@/types/kzhip';

type Props = {
    open: boolean;
    user: User | null;
    categories: CategoryItem[];
    onClose: () => void;
    onSuccess: () => void;
};

type CreateFormData = {
    type: SubmissionType;
    category_id: string;
    is_anonymous: boolean;
    title: string;
    content: string;
    pros: string;
    cons: string;
    evidence: string;
    evidence_files: File[];
};

export function CreateSubmissionModal({
    open,
    user,
    categories,
    onClose,
    onSuccess,
}: Props) {
    const defaultCategoryId = categories[0] ? String(categories[0].id) : '';

    const [data, setDataState] = useState<CreateFormData>({
        type: 'suggestion',
        category_id: defaultCategoryId,
        is_anonymous: true,
        title: '',
        content: '',
        pros: '',
        cons: '',
        evidence: '',
        evidence_files: [],
    });
    const [processing, setProcessing] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const setData = <K extends keyof CreateFormData>(
        key: K,
        value: CreateFormData[K],
    ) => {
        setDataState((prev) => ({ ...prev, [key]: value }));
    };

    const resetForm = () => {
        setDataState({
            type: 'suggestion',
            category_id: defaultCategoryId,
            is_anonymous: true,
            title: '',
            content: '',
            pros: '',
            cons: '',
            evidence: '',
            evidence_files: [],
        });
        setErrors({});
    };

    useEffect(() => {
        if (!data.category_id && defaultCategoryId) {
            setData('category_id', defaultCategoryId);
        }
    }, [defaultCategoryId, data.category_id]);

    if (!open) {
        return null;
    }

    const selectedCategory = categories.find(
        (c) => String(c.id) === data.category_id,
    );

    const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const picked = Array.from(e.target.files ?? []);
        if (picked.length === 0) return;

        const next = [...data.evidence_files, ...picked].slice(0, 5);
        setData('evidence_files', next);
        e.target.value = '';
    };

    const removeFile = (idx: number) => {
        setData(
            'evidence_files',
            data.evidence_files.filter((_, i) => i !== idx),
        );
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setProcessing(true);
        setErrors({});

        try {
            const formData = new FormData();
            formData.append('type', data.type);
            formData.append('category_id', data.category_id);
            formData.append('is_anonymous', data.is_anonymous ? '1' : '0');
            formData.append('title', data.title);
            formData.append('content', data.content);
            if (data.type === 'suggestion') {
                if (data.pros) formData.append('pros', data.pros);
                if (data.cons) formData.append('cons', data.cons);
            } else if (data.evidence) {
                formData.append('evidence', data.evidence);
            }
            for (const file of data.evidence_files) {
                formData.append('evidence_files[]', file);
            }

            const res = await apiFormData<{ id: number; message: string }>(
                '/submissions',
                formData,
            );
            toast.success(res.message || 'Обращение успешно опубликовано.');
            resetForm();
            onSuccess();
        } catch (err) {
            if (err instanceof ApiRequestError) {
                const flatErrors: Record<string, string> = {};
                for (const [key, list] of Object.entries(err.errors)) {
                    if (list[0]) flatErrors[key] = list[0];
                }
                setErrors(flatErrors);
                if (flatErrors.cooldown) {
                    toast.error(flatErrors.cooldown);
                } else if (Object.keys(flatErrors).length === 0) {
                    toast.error(err.message);
                }
            } else {
                toast.error('Не удалось опубликовать обращение.');
            }
        } finally {
            setProcessing(false);
        }
    };

    const handleClose = () => {
        setErrors({});
        onClose();
    };

    const fileError =
        errors.evidence_files ||
        Object.entries(errors).find(([key]) =>
            key.startsWith('evidence_files.'),
        )?.[1];

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-submission-title"
            onClick={(e) => {
                if (e.target === e.currentTarget) {
                    handleClose();
                }
            }}
            className="fixed inset-0 z-40 flex items-center justify-center bg-[#17181575] p-4"
        >
            <div className="max-h-[90vh] w-[min(560px,100%)] overflow-auto rounded-[12px] border border-[#e2e0da] bg-white p-6 shadow-[0_12px_32px_#1718151a]">
                <h2
                    id="create-submission-title"
                    className="mb-1 font-serif text-[24px] leading-[30px] font-normal text-[#20211f]"
                >
                    Новое обращение
                </h2>
                <p className="mb-4 text-[13px] leading-5 text-[#777972]">
                    Выберите, публиковать ли обращение анонимно или с именем.
                </p>

                <form onSubmit={handleSubmit}>
                    <label className="my-3 grid gap-2 text-[13px] font-medium text-[#555751]">
                        Тип обращения
                        <select
                            value={data.type}
                            onChange={(e) =>
                                setData(
                                    'type',
                                    e.target.value as SubmissionType,
                                )
                            }
                            className="min-h-10 w-full rounded-[8px] border border-[#e2e0da] bg-white px-3 py-2 text-[#20211f]"
                        >
                            <option value="suggestion">Предложение</option>
                            <option value="complaint">Жалоба</option>
                        </select>
                        {errors.type && (
                            <span className="text-xs font-normal text-[#9b4d42]">
                                {errors.type}
                            </span>
                        )}
                    </label>

                    <label className="my-3 grid gap-2 text-[13px] font-medium text-[#555751]">
                        Сфера
                        <select
                            value={data.category_id}
                            onChange={(e) =>
                                setData('category_id', e.target.value)
                            }
                            className="min-h-10 w-full rounded-[8px] border border-[#e2e0da] bg-white px-3 py-2 text-[#20211f]"
                        >
                            {categories.map((category) => (
                                <option
                                    key={category.id}
                                    value={String(category.id)}
                                >
                                    {category.name}
                                </option>
                            ))}
                        </select>
                        {selectedCategory?.description && (
                            <small className="text-[12px] leading-[18px] font-normal text-[#777972]">
                                {selectedCategory.description}
                            </small>
                        )}
                        {errors.category_id && (
                            <span className="text-xs font-normal text-[#9b4d42]">
                                {errors.category_id}
                            </span>
                        )}
                    </label>

                    <label className="my-3 grid gap-2 text-[13px] font-medium text-[#555751]">
                        Публикация
                        <select
                            value={data.is_anonymous ? 'anonymous' : 'named'}
                            onChange={(e) =>
                                setData(
                                    'is_anonymous',
                                    e.target.value === 'anonymous',
                                )
                            }
                            className="min-h-10 w-full rounded-[8px] border border-[#e2e0da] bg-white px-3 py-2 text-[#20211f]"
                        >
                            <option value="anonymous">Анонимно</option>
                            <option value="named">
                                С указанием имени (
                                {user?.nickname ?? 'из профиля'})
                            </option>
                        </select>
                        {errors.is_anonymous && (
                            <span className="text-xs font-normal text-[#9b4d42]">
                                {errors.is_anonymous}
                            </span>
                        )}
                    </label>

                    <label className="my-3 grid gap-2 text-[13px] font-medium text-[#555751]">
                        Краткий заголовок
                        <input
                            type="text"
                            required
                            minLength={3}
                            maxLength={180}
                            value={data.title}
                            onChange={(e) => setData('title', e.target.value)}
                            placeholder="Жалоба: ... или Предложение: ..."
                            className="min-h-10 w-full rounded-[8px] border border-[#e2e0da] bg-white px-3 py-2 text-[#20211f] placeholder:text-[#777972]"
                        />
                        {errors.title && (
                            <span className="text-xs font-normal text-[#9b4d42]">
                                {errors.title}
                            </span>
                        )}
                    </label>

                    <p className="-mt-1 mb-3 text-[12px] leading-[18px] text-[#777972]">
                        {data.type === 'complaint'
                            ? 'Опишите проверяемые факты и последствия. Если жалоба касается блога или игрока, укажите доказательства.'
                            : 'Проверьте, не дублирует ли предложение уже существующую идею, и укажите плюсы и возможные минусы.'}
                    </p>

                    <label className="my-3 grid gap-2 text-[13px] font-medium text-[#555751]">
                        Полный текст обращения
                        <textarea
                            required
                            maxLength={20000}
                            value={data.content}
                            onChange={(e) => setData('content', e.target.value)}
                            placeholder="Факт: что произошло? Последствие: чем это неудобно? Действие: что можно изменить?"
                            className="min-h-[120px] w-full resize-y rounded-[8px] border border-[#e2e0da] bg-white px-3 py-2 leading-[21px] text-[#20211f] placeholder:text-[#777972]"
                        />
                        {errors.content && (
                            <span className="text-xs font-normal text-[#9b4d42]">
                                {errors.content}
                            </span>
                        )}
                    </label>

                    {data.type === 'suggestion' && (
                        <div className="grid gap-3 sm:grid-cols-2">
                            <label className="grid gap-2 text-[13px] font-medium text-[#555751]">
                                Плюсы идеи (необязательно)
                                <textarea
                                    maxLength={5000}
                                    value={data.pros}
                                    onChange={(e) =>
                                        setData('pros', e.target.value)
                                    }
                                    placeholder="Что улучшит это предложение?"
                                    className="min-h-[84px] w-full resize-y rounded-[8px] border border-[#e2e0da] bg-white px-3 py-2 text-[13px] leading-5 font-normal text-[#20211f] placeholder:text-[#777972]"
                                />
                                {errors.pros && (
                                    <span className="text-xs font-normal text-[#9b4d42]">
                                        {errors.pros}
                                    </span>
                                )}
                            </label>

                            <label className="grid gap-2 text-[13px] font-medium text-[#555751]">
                                Минусы идеи (необязательно)
                                <textarea
                                    maxLength={5000}
                                    value={data.cons}
                                    onChange={(e) =>
                                        setData('cons', e.target.value)
                                    }
                                    placeholder="Какие есть риски или сложности?"
                                    className="min-h-[84px] w-full resize-y rounded-[8px] border border-[#e2e0da] bg-white px-3 py-2 text-[13px] leading-5 font-normal text-[#20211f] placeholder:text-[#777972]"
                                />
                                {errors.cons && (
                                    <span className="text-xs font-normal text-[#9b4d42]">
                                        {errors.cons}
                                    </span>
                                )}
                            </label>
                        </div>
                    )}

                    {data.type === 'complaint' && (
                        <label className="my-3 grid gap-2 text-[13px] font-medium text-[#555751]">
                            Доказательства (необязательно)
                            <small className="text-[12px] leading-[18px] font-normal text-[#777972]">
                                Можно расписать словами/ссылками или прикрепить
                                файлы ниже. Доказательства видны только вам и
                                верху, чтобы при анонимности не раскрыть
                                личность.
                            </small>
                            <textarea
                                maxLength={1000}
                                value={data.evidence}
                                onChange={(e) =>
                                    setData('evidence', e.target.value)
                                }
                                placeholder="Описание, ссылки на скриншоты или пояснение, где переданы доказательства"
                                className="min-h-[88px] w-full resize-y rounded-[8px] border border-[#e2e0da] bg-white px-3 py-2 text-[13px] leading-5 font-normal text-[#20211f] placeholder:text-[#777972]"
                            />
                            {errors.evidence && (
                                <span className="text-xs font-normal text-[#9b4d42]">
                                    {errors.evidence}
                                </span>
                            )}
                        </label>
                    )}

                    <div className="my-3 grid gap-2 text-[13px] font-medium text-[#555751]">
                        <span>
                            {data.type === 'complaint'
                                ? 'Прикрепить файлы доказательств (до 5 файлов, до 10 МБ)'
                                : 'Прикрепить файлы к предложению (до 5 файлов, до 10 МБ)'}
                        </span>
                        <input
                            type="file"
                            multiple
                            accept="image/png,image/jpeg,image/webp,image/gif,.pdf"
                            onChange={handleFileChange}
                            className="block w-full cursor-pointer rounded-[8px] border border-[#e2e0da] bg-[#f7f6f3] px-3 py-2 text-[12px] font-normal text-[#555751] file:mr-3 file:cursor-pointer file:rounded-[6px] file:border file:border-[#e2e0da] file:bg-white file:px-2.5 file:py-1 file:text-[12px] file:font-medium file:text-[#20211f]"
                        />
                        {data.evidence_files.length > 0 && (
                            <ul className="grid gap-1.5">
                                {data.evidence_files.map((file, idx) => (
                                    <li
                                        key={`${file.name}-${idx}`}
                                        className="flex items-center justify-between rounded-[6px] border border-[#e2e0da] bg-[#fcfcfb] px-2.5 py-1.5 text-[12px] font-normal text-[#555751]"
                                    >
                                        <span className="truncate">
                                            {file.name}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => removeFile(idx)}
                                            className="ml-2 cursor-pointer px-1 text-[#777972] hover:text-[#20211f]"
                                        >
                                            ×
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {fileError && (
                            <span className="text-xs font-normal text-[#9b4d42]">
                                {fileError}
                            </span>
                        )}
                    </div>

                    <p className="mt-2 text-[12px] leading-[18px] text-[#777972]">
                        Пожалуйста, соблюдайте{' '}
                        <a
                            href="https://catwar.net/about?id=1"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#20211f] underline underline-offset-2"
                        >
                            правила сайта
                        </a>{' '}
                        и КЖиПа! Рассмотрение может занять время.
                    </p>

                    <div className="mt-4 flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={handleClose}
                            className="min-h-10 cursor-pointer rounded-[8px] border border-[#e2e0da] bg-white px-4 py-2 text-[14px] font-medium text-[#20211f] hover:bg-[#f0efeb]"
                        >
                            Отмена
                        </button>
                        <button
                            type="submit"
                            disabled={processing}
                            className="min-h-10 cursor-pointer rounded-[8px] border border-[#20211f] bg-[#20211f] px-4 py-2 text-[14px] font-medium text-white hover:bg-[#3b3c39] disabled:opacity-60"
                        >
                            {processing
                                ? 'Публикация...'
                                : data.is_anonymous
                                  ? 'Опубликовать анонимно'
                                  : 'Опубликовать с именем'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
