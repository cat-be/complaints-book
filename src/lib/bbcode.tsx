import { Fragment } from 'react';
import type { ReactNode } from 'react';

export type QuoteJumpTarget = {
    source: 'submission' | 'comment';
    id?: number;
    quoteText: string;
};

type BBNode =
    | { type: 'text'; text: string }
    | {
          type: 'tag';
          tag: string;
          attr: string | null;
          attrs: Record<string, string>;
          children: BBNode[];
      };

const SELF_CLOSING_TAGS = new Set(['br', 'hr']);

const ALLOWED_TAGS = new Set([
    'b',
    'i',
    'u',
    's',
    'o',
    'center',
    'right',
    'justify',
    'url',
    'img',
    'color',
    'size',
    'quote',
    'code',
    'block',
    'ul',
    'ol',
    'li',
    'br',
    'hr',
]);

function parseAttrs(raw: string): {
    attr: string | null;
    attrs: Record<string, string>;
} {
    const trimmed = raw.trim();
    if (!trimmed) {
        return { attr: null, attrs: {} };
    }

    if (trimmed.startsWith('=')) {
        const val = trimmed.slice(1).trim().replace(/^["']|["']$/g, '');
        return { attr: val, attrs: {} };
    }

    const attrs: Record<string, string> = {};
    const attrRegex = /([a-z0-9_]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/gi;
    let match: RegExpExecArray | null;

    while ((match = attrRegex.exec(trimmed)) !== null) {
        attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? '';
    }

    return { attr: null, attrs };
}

function parseBBCode(input: string): BBNode[] {
    const root: BBNode[] = [];
    const stack: Array<{
        tag: string;
        attr: string | null;
        attrs: Record<string, string>;
        children: BBNode[];
    }> = [];

    const tokenRegex = /\[(\/?)([a-z0-9_]+)((?:=[^\]]*|\s+[^\]]*)?)\]/gi;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    const pushNode = (node: BBNode) => {
        if (stack.length > 0) {
            stack[stack.length - 1].children.push(node);
        } else {
            root.push(node);
        }
    };

    while ((match = tokenRegex.exec(input)) !== null) {
        if (match.index > lastIndex) {
            pushNode({
                type: 'text',
                text: input.slice(lastIndex, match.index),
            });
        }

        const isClosing = match[1] === '/';
        const tag = match[2].toLowerCase();
        const rawAttrs = match[3] ?? '';

        if (!ALLOWED_TAGS.has(tag)) {
            pushNode({ type: 'text', text: match[0] });
            lastIndex = tokenRegex.lastIndex;
            continue;
        }

        if (isClosing) {
            let foundIndex = -1;
            for (let i = stack.length - 1; i >= 0; i--) {
                if (stack[i].tag === tag) {
                    foundIndex = i;
                    break;
                }
            }

            if (foundIndex === -1) {
                pushNode({ type: 'text', text: match[0] });
            } else {
                while (stack.length > foundIndex) {
                    const popped = stack.pop()!;
                    pushNode({
                        type: 'tag',
                        tag: popped.tag,
                        attr: popped.attr,
                        attrs: popped.attrs,
                        children: popped.children,
                    });
                }
            }
        } else if (SELF_CLOSING_TAGS.has(tag)) {
            pushNode({
                type: 'tag',
                tag,
                attr: null,
                attrs: {},
                children: [],
            });
        } else {
            const { attr, attrs } = parseAttrs(rawAttrs);
            stack.push({
                tag,
                attr,
                attrs,
                children: [],
            });
        }

        lastIndex = tokenRegex.lastIndex;
    }

    if (lastIndex < input.length) {
        pushNode({ type: 'text', text: input.slice(lastIndex) });
    }

    while (stack.length > 0) {
        const popped = stack.pop()!;
        pushNode({
            type: 'tag',
            tag: popped.tag,
            attr: popped.attr,
            attrs: popped.attrs,
            children: popped.children,
        });
    }

    return root;
}

function extractPlainText(nodes: BBNode[]): string {
    return nodes
        .map((node) =>
            node.type === 'text' ? node.text : extractPlainText(node.children),
        )
        .join('');
}

function isSafeHttpUrl(url: string | null | undefined): string | null {
    if (!url) return null;
    const trimmed = url.trim();
    if (/^https?:\/\/\S+$/i.test(trimmed)) {
        return trimmed;
    }
    return null;
}

function isSafeColor(color: string | null | undefined): string | undefined {
    if (!color) return undefined;
    const trimmed = color.trim();
    if (/^#[0-9a-f]{3,8}$/i.test(trimmed) || /^[a-z]{3,20}$/i.test(trimmed)) {
        return trimmed;
    }
    return undefined;
}

function renderNodes(
    nodes: BBNode[],
    onQuoteClick?: (target: QuoteJumpTarget) => void,
    keyPrefix = 'bb',
): ReactNode[] {
    return nodes.map((node, index) => {
        const key = `${keyPrefix}-${index}`;

        if (node.type === 'text') {
            return <Fragment key={key}>{node.text}</Fragment>;
        }

        const children = renderNodes(node.children, onQuoteClick, key);

        switch (node.tag) {
            case 'b':
                return <strong key={key}>{children}</strong>;
            case 'i':
                return <em key={key}>{children}</em>;
            case 'u':
                return (
                    <span key={key} className="underline underline-offset-2">
                        {children}
                    </span>
                );
            case 's':
                return (
                    <span key={key} className="line-through">
                        {children}
                    </span>
                );
            case 'o':
                return (
                    <span key={key} className="overline">
                        {children}
                    </span>
                );
            case 'center':
                return (
                    <div key={key} className="text-center">
                        {children}
                    </div>
                );
            case 'right':
                return (
                    <div key={key} className="text-right">
                        {children}
                    </div>
                );
            case 'justify':
                return (
                    <div key={key} className="text-justify">
                        {children}
                    </div>
                );
            case 'br':
                return <br key={key} />;
            case 'hr':
                return (
                    <hr key={key} className="my-2 border-t border-[#e2e0da]" />
                );
            case 'color': {
                const color = isSafeColor(node.attr);
                return (
                    <span key={key} style={color ? { color } : undefined}>
                        {children}
                    </span>
                );
            }
            case 'size': {
                const raw = Number(node.attr);
                const px = Number.isFinite(raw)
                    ? Math.min(24, Math.max(11, raw))
                    : undefined;
                return (
                    <span
                        key={key}
                        style={px ? { fontSize: `${px}px` } : undefined}
                    >
                        {children}
                    </span>
                );
            }
            case 'url': {
                const plain = extractPlainText(node.children).trim();
                const href = isSafeHttpUrl(node.attr ?? plain);
                if (!href) {
                    return <Fragment key={key}>{children}</Fragment>;
                }
                return (
                    <a
                        key={key}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#20211f] underline underline-offset-2 hover:text-[#555751]"
                    >
                        {plain || href}
                    </a>
                );
            }
            case 'img': {
                const src = isSafeHttpUrl(
                    node.attr ?? extractPlainText(node.children),
                );
                if (!src) {
                    return <Fragment key={key}>{children}</Fragment>;
                }
                return (
                    <img
                        key={key}
                        src={src}
                        alt="Изображение"
                        loading="lazy"
                        className="my-1.5 max-h-80 max-w-full rounded-[6px] border border-[#e2e0da] object-contain"
                    />
                );
            }
            case 'code':
                return (
                    <code
                        key={key}
                        className="rounded-[4px] bg-[#f0efeb] px-1.5 py-0.5 font-mono text-[12px] text-[#20211f]"
                    >
                        {children}
                    </code>
                );
            case 'block':
                return (
                    <div
                        key={key}
                        className="my-1.5 rounded-[6px] border border-[#e2e0da] bg-[#f7f6f3] px-3 py-2 text-[13px]"
                    >
                        {children}
                    </div>
                );
            case 'ul':
                return (
                    <ul key={key} className="my-1.5 list-disc pl-5">
                        {children}
                    </ul>
                );
            case 'ol':
                return (
                    <ol key={key} className="my-1.5 list-decimal pl-5">
                        {children}
                    </ol>
                );
            case 'li':
                return <li key={key}>{children}</li>;
            case 'quote': {
                const source =
                    node.attrs.source === 'comment'
                        ? 'comment'
                        : node.attrs.source === 'submission'
                          ? 'submission'
                          : null;
                const refId = node.attrs.id ? Number(node.attrs.id) : undefined;
                const author = node.attrs.author || node.attr;
                const quoteText = extractPlainText(node.children).trim();
                const clickable = Boolean(source && onQuoteClick);

                return (
                    <blockquote
                        key={key}
                        role={clickable ? 'button' : undefined}
                        tabIndex={clickable ? 0 : undefined}
                        onClick={
                            clickable
                                ? () =>
                                      onQuoteClick?.({
                                          source: source!,
                                          id: Number.isFinite(refId)
                                              ? refId
                                              : undefined,
                                          quoteText,
                                      })
                                : undefined
                        }
                        onKeyDown={
                            clickable
                                ? (e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault();
                                          onQuoteClick?.({
                                              source: source!,
                                              id: Number.isFinite(refId)
                                                  ? refId
                                                  : undefined,
                                              quoteText,
                                          });
                                      }
                                  }
                                : undefined
                        }
                        title={
                            clickable
                                ? 'Нажмите, чтобы перейти к цитируемому месту'
                                : undefined
                        }
                        className={`my-1.5 rounded-r-[6px] border-l-2 border-[#777972] bg-[#f0efeb] px-3 py-2 text-[12px] leading-[18px] text-[#555751] ${
                            clickable
                                ? 'cursor-pointer transition-colors hover:bg-[#e7e5df]'
                                : ''
                        }`}
                    >
                        {author && (
                            <span className="mb-0.5 block text-[11px] font-medium text-[#20211f]">
                                Цитата · {author}
                            </span>
                        )}
                        <div className="whitespace-pre-line">{children}</div>
                    </blockquote>
                );
            }
            default:
                return <Fragment key={key}>{children}</Fragment>;
        }
    });
}

export function BBCodeText({
    text,
    onQuoteClick,
    className = '',
}: {
    text: string;
    onQuoteClick?: (target: QuoteJumpTarget) => void;
    className?: string;
}) {
    const ast = parseBBCode(text);

    return (
        <div className={`whitespace-pre-line break-words ${className}`}>
            {renderNodes(ast, onQuoteClick)}
        </div>
    );
}
