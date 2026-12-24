import { CategoryList } from '@/components/kzhip/CategoryList';
import type { CategoryItem, SubmissionFilters, SubmissionStatus } from '@/types/kzhip';

type Props = {
    categories: CategoryItem[];
    selectedCategory: string;
    selectedStatus: SubmissionFilters['status'];
    onSelectCategory: (slug: string) => void;
    onSelectStatus: (status: SubmissionFilters['status']) => void;
};

const STATUS_ITEMS: Array<{
    value: SubmissionStatus;
    label: string;
    hint: string;
}> = [
    { value: 'new', label: 'Новая', hint: 'обращение получено' },
    { value: 'reviewing', label: 'На рассмотрении', hint: 'ищем решение' },
    {
        value: 'needs_clarification',
        label: 'Требует уточнения',
        hint: 'нужны детали',
    },
    { value: 'transferred', label: 'Передано', hint: 'направлено по сфере' },
    { value: 'in_progress', label: 'В работе', hint: 'вопрос решается' },
    { value: 'approved', label: 'Одобрено', hint: 'идея принята' },
    { value: 'resolved', label: 'Решено', hint: 'вопрос закрыт' },
    { value: 'rejected', label: 'Отклонено', hint: 'не принято' },
    { value: 'archived', label: 'Архивировано', hint: 'перенесено в архив' },
];

export function Sidebar({
    categories,
    selectedCategory,
    selectedStatus,
    onSelectCategory,
    onSelectStatus,
}: Props) {
    const totalCount = categories.reduce(
        (sum, category) => sum + (category.submissions_count ?? 0),
        0,
    );

    return (
        <aside className="grid content-start gap-3">
            <div className="hidden rounded-[12px] border border-[#e2e0da] bg-white p-4 shadow-[0_1px_2px_#20211f0a] md:block">
                <h3 className="mb-3 text-[14px] leading-5 font-semibold text-[#20211f]">
                    Сферы
                </h3>
                <CategoryList
                    categories={categories}
                    selectedCategory={selectedCategory}
                    totalCount={totalCount}
                    onSelectCategory={onSelectCategory}
                />
            </div>

            <div className="rounded-[12px] border border-[#e2e0da] bg-white p-4 shadow-[0_1px_2px_#20211f0a]">
                <div className="relative ml-1 border-l border-[#d4d2cc] pl-4">
                    {STATUS_ITEMS.map((item) => {
                        const active = selectedStatus === item.value;

                        return (
                            <button
                                key={item.value}
                                type="button"
                                onClick={() =>
                                    onSelectStatus(active ? 'all' : item.value)
                                }
                                className={`relative block w-full cursor-pointer pb-2.5 text-left text-[12px] leading-[17px] last:pb-0 ${
                                    active
                                        ? 'font-medium text-[#20211f]'
                                        : 'text-[#555751] hover:text-[#20211f]'
                                }`}
                            >
                                <span
                                    className={`absolute top-[5px] -left-[20px] h-[7px] w-[7px] rounded-full border border-white ${
                                        active ? 'bg-[#20211f]' : 'bg-[#777972]'
                                    }`}
                                />
                                {item.label} — {item.hint}
                            </button>
                        );
                    })}
                </div>
            </div>
        </aside>
    );
}
