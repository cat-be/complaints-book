import type { CategoryItem } from '@/types/kzhip';

type Props = {
    categories: CategoryItem[];
    selectedCategory: string;
    totalCount: number;
    onSelectCategory: (slug: string) => void;
};

export function CategoryList({
    categories,
    selectedCategory,
    totalCount,
    onSelectCategory,
}: Props) {
    return (
        <div>
            <div className="flex min-h-9 items-center justify-between border-b border-[#efeee9] py-1 text-[13px] text-[#555751]">
                <button
                    type="button"
                    onClick={() => onSelectCategory('all')}
                    className={`min-h-8 flex-1 cursor-pointer rounded-[6px] px-2 py-1 text-left transition-colors ${
                        selectedCategory === 'all'
                            ? 'bg-[#f0efeb] font-medium text-[#20211f]'
                            : 'hover:bg-[#f0efeb] hover:text-[#20211f]'
                    }`}
                >
                    Все сферы
                </button>
                <span className="min-w-6 text-right font-mono text-[12px] text-[#777972]">
                    {totalCount}
                </span>
            </div>

            {categories.map((category) => {
                const active = selectedCategory === category.slug;

                return (
                    <div
                        key={category.id}
                        className="flex min-h-9 items-center justify-between border-b border-[#efeee9] py-1 text-[13px] text-[#555751] last:border-b-0"
                    >
                        <button
                            type="button"
                            onClick={() => onSelectCategory(category.slug)}
                            className={`min-h-8 flex-1 cursor-pointer rounded-[6px] px-2 py-1 text-left transition-colors ${
                                active
                                    ? 'bg-[#f0efeb] font-medium text-[#20211f]'
                                    : 'hover:bg-[#f0efeb] hover:text-[#20211f]'
                            }`}
                        >
                            {category.name}
                            {category.is_active === false && (
                                <span className="ml-1.5 text-[11px] text-[#777972]">
                                    (архив)
                                </span>
                            )}
                        </button>
                        <span className="min-w-6 text-right font-mono text-[12px] text-[#777972]">
                            {category.submissions_count ?? 0}
                        </span>
                    </div>
                );
            })}
        </div>
    );
}
