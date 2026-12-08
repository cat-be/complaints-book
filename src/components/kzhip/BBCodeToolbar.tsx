import type { RefObject } from 'react';

type Props = {
    textareaRef: RefObject<HTMLTextAreaElement | null>;
    value: string;
    onChange: (nextValue: string) => void;
};

type TagPreset = {
    label: string;
    title: string;
    open: string;
    close: string;
    selfClosing?: boolean;
};

const TAG_PRESETS: TagPreset[] = [
    { label: 'B', title: 'Жирный', open: '[b]', close: '[/b]' },
    { label: 'I', title: 'Курсив', open: '[i]', close: '[/i]' },
    { label: 'U', title: 'Подчёркнутый', open: '[u]', close: '[/u]' },
    { label: 'S', title: 'Зачёркнутый', open: '[s]', close: '[/s]' },
    { label: 'Ō', title: 'Надчёркнутый', open: '[o]', close: '[/o]' },
    { label: 'center', title: 'По центру', open: '[center]', close: '[/center]' },
    { label: 'right', title: 'По правому краю', open: '[right]', close: '[/right]' },
    { label: 'url', title: 'Ссылка', open: '[url=https://]', close: '[/url]' },
    { label: 'img', title: 'Изображение по ссылке', open: '[img]', close: '[/img]' },
    { label: 'color', title: 'Цвет текста', open: '[color=#555751]', close: '[/color]' },
    { label: 'size', title: 'Размер шрифта (11-24)', open: '[size=16]', close: '[/size]' },
    { label: 'quote', title: 'Цитата', open: '[quote]', close: '[/quote]' },
    { label: 'block', title: 'Выделенный блок', open: '[block]', close: '[/block]' },
    { label: 'code', title: 'Код / моноширинный', open: '[code]', close: '[/code]' },
    { label: 'ul', title: 'Список с точками', open: '[ul]\n[li]', close: '[/li]\n[/ul]' },
    { label: 'ol', title: 'Нумерованный список', open: '[ol]\n[li]', close: '[/li]\n[/ol]' },
    { label: 'li', title: 'Пункт списка', open: '[li]', close: '[/li]' },
    { label: 'hr', title: 'Разделитель', open: '[hr]', close: '', selfClosing: true },
];

export function BBCodeToolbar({ textareaRef, value, onChange }: Props) {
    const applyTag = (preset: TagPreset) => {
        const el = textareaRef.current;
        if (!el) {
            onChange(`${value}${preset.open}${preset.close}`);
            return;
        }

        const start = el.selectionStart ?? value.length;
        const end = el.selectionEnd ?? value.length;
        const selected = value.slice(start, end);

        const nextText =
            value.slice(0, start) +
            preset.open +
            selected +
            preset.close +
            value.slice(end);

        onChange(nextText);

        requestAnimationFrame(() => {
            el.focus();
            if (preset.selfClosing) {
                const pos = start + preset.open.length;
                el.setSelectionRange(pos, pos);
            } else if (selected.length > 0) {
                const pos =
                    start + preset.open.length + selected.length + preset.close.length;
                el.setSelectionRange(pos, pos);
            } else {
                const pos = start + preset.open.length;
                el.setSelectionRange(pos, pos);
            }
        });
    };

    return (
        <div className="flex flex-wrap items-center gap-1 rounded-t-[8px] border border-b-0 border-[#e2e0da] bg-[#f7f6f3] px-2 py-1.5">
            {TAG_PRESETS.map((preset) => (
                <button
                    key={preset.label}
                    type="button"
                    title={preset.title}
                    onClick={() => applyTag(preset)}
                    className={`min-h-7 cursor-pointer rounded-[5px] border border-[#e2e0da] bg-white px-2 py-0.5 text-[11px] text-[#20211f] transition-colors hover:bg-[#f0efeb] ${
                        preset.label === 'B'
                            ? 'font-bold'
                            : preset.label === 'I'
                              ? 'italic'
                              : preset.label === 'U'
                                ? 'underline'
                                : preset.label === 'S'
                                  ? 'line-through'
                                  : 'font-medium'
                    }`}
                >
                    {preset.label}
                </button>
            ))}
        </div>
    );
}
