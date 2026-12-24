import type { StatusOption, SubmissionFilters, SubmissionType } from '@/types/kzhip';

type Props = {
    filters: SubmissionFilters;
    statusOptions: StatusOption[];
    searchInput: string;
    onSearchInputChange: (value: string) => void;
    onTypeChange: (type: 'all' | SubmissionType) => void;
    onStatusChange: (status: SubmissionFilters['status']) => void;
};

const TYPE_TABS: Array<{ value: 'all' | SubmissionType; label: string }> = [
    { value: 'all', label: 'Все обращения' },
    { value: 'complaint', label: 'Жалобы' },
    { value: 'suggestion', label: 'Предложения' },
];

export function Filters({
    filters,
    statusOptions,
    searchInput,
    onSearchInputChange,
    onTypeChange,
    onStatusChange,
}: Props) {
    return (
        <section
            aria-label="Фильтры обращений"
            className="flex flex-wrap items-center gap-2 border-b border-[#e2e0da] pb-3"
        >
            <div className="flex items-center gap-1 overflow-x-auto">
                {TYPE_TABS.map((tab) => {
                    const active = filters.type === tab.value;

                    return (
                        <button
                            key={tab.value}
                            type="button"
                            onClick={() => onTypeChange(tab.value)}
                            className={`min-h-9 cursor-pointer rounded-[7px] border px-3 py-1.5 text-[14px] whitespace-nowrap transition-colors ${
                                active
                                    ? 'border-[#e2e0da] bg-white font-normal text-[#20211f] shadow-[0_1px_2px_#20211f0a]'
                                    : 'border-transparent bg-transparent text-[#555751] hover:bg-[#f0efeb]'
                            }`}
                        >
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
                <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => onSearchInputChange(e.target.value)}
                    placeholder="Поиск по заголовку и тексту..."
                    aria-label="Поиск обращений"
                    className="min-h-9 min-w-0 flex-1 rounded-[7px] border border-[#e2e0da] bg-white px-3 py-1.5 text-[13px] text-[#20211f] placeholder:text-[#777972] focus:border-[#777972] focus:outline-none sm:w-64 sm:flex-none"
                />

                <select
                    value={filters.status}
                    onChange={(e) =>
                        onStatusChange(
                            e.target.value as SubmissionFilters['status'],
                        )
                    }
                    aria-label="Фильтр статуса"
                    className="min-h-9 shrink-0 rounded-[7px] border border-[#e2e0da] bg-white px-2.5 py-1.5 text-[13px] text-[#555751] focus:border-[#777972] focus:outline-none"
                >
                    <option value="all">Любой статус</option>
                    {statusOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
            </div>
        </section>
    );
}
