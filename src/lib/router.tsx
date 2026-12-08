import type { AnchorHTMLAttributes, MouseEvent } from 'react';
import { useEffect, useState } from 'react';

export type LocationState = {
    pathname: string;
    search: string;
};

function parseHash(): LocationState {
    if (typeof window === 'undefined') {
        return { pathname: '/', search: '' };
    }
    const raw = window.location.hash.replace(/^#/, '');
    if (!raw) {
        // Fallback: also allow ?open=... from regular query string
        return { pathname: '/', search: window.location.search };
    }
    const qIndex = raw.indexOf('?');
    if (qIndex === -1) {
        return { pathname: raw.startsWith('/') ? raw : `/${raw}`, search: '' };
    }
    const p = raw.slice(0, qIndex);
    const s = raw.slice(qIndex);
    return { pathname: p.startsWith('/') ? p : `/${p}`, search: s };
}

export function navigate(to: string, replace = false): void {
    if (typeof window === 'undefined') return;
    const normalized = to.startsWith('/') ? to : `/${to}`;
    const targetHash = `#${normalized}`;
    if (replace) {
        window.history.replaceState(null, '', targetHash);
        window.dispatchEvent(new HashChangeEvent('hashchange'));
    } else {
        window.location.hash = targetHash;
    }
}

export function replaceHashSearch(search: string): void {
    if (typeof window === 'undefined') return;
    const current = parseHash();
    const nextHash = search ? `#${current.pathname}?${search}` : `#${current.pathname}`;
    window.history.replaceState(window.history.state, '', nextHash);
}

export function useLocation(): LocationState {
    const [loc, setLoc] = useState<LocationState>(parseHash);

    useEffect(() => {
        const handler = () => setLoc(parseHash());
        window.addEventListener('hashchange', handler);
        return () => window.removeEventListener('hashchange', handler);
    }, []);

    return loc;
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
    href: string;
};

export function Link({ href, onClick, children, ...rest }: LinkProps) {
    const normalized = href.startsWith('/') ? `#${href}` : href;

    const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (e.defaultPrevented) return;
        if (href.startsWith('http://') || href.startsWith('https://')) return;
        e.preventDefault();
        navigate(href);
    };

    return (
        <a href={normalized} onClick={handleClick} {...rest}>
            {children}
        </a>
    );
}
