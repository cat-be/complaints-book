import { useState } from 'react';
import { CategoryList } from '@/components/kzhip/CategoryList';
import type { CategoryItem } from '@/types/kzhip';

type Props = {
    categories: CategoryItem[];
    selectedCategory: string;
    onSelectCategory: (slug: string) => void;
};

export function MobileCategories({
    categories,
    selectedCategory,
    onSelectCategory,
}: Props) {
    const [open, setOpen] = useState(false);

    const totalCount = categories.reduce(
        (sum, category) => sum + (category.submissions_count ?? 0),
        0,
    );
    const selectedName =
        selectedCategory === 'all'
            ? 'Все сферы'
            : (categories.find((c) => c.slug === selectedCategory)?.name ??
              'Все сферы');

    return (
        <details
            open={open}
            onToggle={(e) => setOpen(e.currentTarget.open)}
            className="mb-4 rounded-[10px] border border-[#e2e0da] bg-white shadow-[0_1px_2px_#20211f0a] md:hidden"
        >
            <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-[14px] font-medium text-[#20211f] select-none [&::-webkit-details-marker]:hidden">
                <span>{selectedName}</span>
                <span className="text-base leading-none text-[#777972]">
                    {open ? '−' : '＋'}
                </span>
            </summary>

            <div className="border-t border-[#e2e0da] px-3 py-2">
                <CategoryList
                    categories={categories}
                    selectedCategory={selectedCategory}
                    totalCount={totalCount}
                    onSelectCategory={(slug) => {
                        onSelectCategory(slug);
                        setOpen(false);
                    }}
                />
            </div>
        </details>
    );
}
