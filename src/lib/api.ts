export class ApiRequestError extends Error {
    public status: number;
    public errors: Record<string, string[]>;

    constructor(
        message: string,
        status: number,
        errors: Record<string, string[]> = {},
    ) {
        super(message);
        this.status = status;
        this.errors = errors;
    }
}

const DEFAULT_API_URL =
    'https://cpvvpoxgsoznyiizxzbt.supabase.co/functions/v1/kzhip-api';

export const API_URL = (
    (import.meta.env.VITE_API_URL as string | undefined) || DEFAULT_API_URL
).replace(/\/+$/, '');

export const SUPABASE_ANON_KEY =
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '';

const TOKEN_STORAGE_KEY = 'kzhip_session_token';
const GET_TIMEOUT_MS = 12000;
const MUTATION_TIMEOUT_MS = 20000;

export function getSessionToken(): string | null {
    if (typeof window === 'undefined') return null;
    return (
        window.localStorage.getItem(TOKEN_STORAGE_KEY) ||
        window.sessionStorage.getItem(TOKEN_STORAGE_KEY)
    );
}

export function setSessionToken(token: string | null, remember = true): void {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    if (!token) return;
    if (remember) {
        window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
        window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    }
}

function buildMutationHeaders(isJson = true): Record<string, string> {
    const headers: Record<string, string> = {
        Accept: 'application/json',
    };
    if (isJson) {
        headers['Content-Type'] = 'application/json';
    }
    if (SUPABASE_ANON_KEY) {
        headers.apikey = SUPABASE_ANON_KEY;
        headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
    }
    const token = getSessionToken();
    if (token) {
        headers['x-kzhip-token'] = token;
    }
    return headers;
}

function resolveUrl(path: string): string {
    if (path.startsWith('http://') || path.startsWith('https://')) {
        return path;
    }
    const normalized = path.startsWith('/') ? path : `/${path}`;
    return `${API_URL}${normalized}`;
}

function resolveGetUrl(path: string): string {
    const base = resolveUrl(path);
    const token = getSessionToken();
    if (!token) {
        return base;
    }
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}_t=${encodeURIComponent(token)}`;
}

async function fetchWithTimeout(
    url: string,
    init: RequestInit,
    timeoutMs: number,
): Promise<Response> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...init, signal: controller.signal });
    } finally {
        window.clearTimeout(timer);
    }
}

async function handleResponse<T>(response: Response): Promise<T> {
    const data = (await response.json().catch(() => ({}))) as {
        message?: string;
        errors?: Record<string, string[]>;
    };

    if (!response.ok) {
        if (response.status === 401) {
            setSessionToken(null);
        }
        const firstFieldError = data.errors
            ? Object.values(data.errors)[0]?.[0]
            : undefined;
        throw new ApiRequestError(
            firstFieldError ?? data.message ?? 'Произошла ошибка запроса.',
            response.status,
            data.errors ?? {},
        );
    }

    return data as T;
}

export async function apiGet<T>(path: string, retries = 1): Promise<T> {
    let lastError: unknown;

    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            // Simple CORS GET (only Accept header + optional _t param) avoids OPTIONS preflight roundtrips on Safari/mobile.
            const response = await fetchWithTimeout(
                resolveGetUrl(path),
                {
                    method: 'GET',
                    headers: { Accept: 'application/json' },
                },
                GET_TIMEOUT_MS,
            );
            return await handleResponse<T>(response);
        } catch (err) {
            lastError = err;
            if (err instanceof ApiRequestError) {
                throw err;
            }
            if (attempt < retries) {
                await new Promise((r) => window.setTimeout(r, 350));
            }
        }
    }

    throw lastError;
}

export async function apiJson<T>(
    path: string,
    method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    body?: Record<string, unknown>,
): Promise<T> {
    const response = await fetchWithTimeout(
        resolveUrl(path),
        {
            method,
            headers: buildMutationHeaders(true),
            body: body ? JSON.stringify(body) : undefined,
        },
        MUTATION_TIMEOUT_MS,
    );
    return handleResponse<T>(response);
}

export async function apiFormData<T>(
    path: string,
    formData: FormData,
): Promise<T> {
    const response = await fetchWithTimeout(
        resolveUrl(path),
        {
            method: 'POST',
            headers: buildMutationHeaders(false),
            body: formData,
        },
        35000,
    );
    return handleResponse<T>(response);
}
