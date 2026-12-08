import bcrypt from 'bcryptjs';

const secretSource =
    Deno.env.get('KZHIP_JWT_SECRET') ??
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ??
    'kzhip-dev-secret-change-me';

let cachedKey: CryptoKey | null = null;

async function getHmacKey(): Promise<CryptoKey> {
    if (cachedKey) {
        return cachedKey;
    }

    const enc = new TextEncoder().encode(secretSource);
    const hash = await crypto.subtle.digest('SHA-256', enc);
    cachedKey = await crypto.subtle.importKey(
        'raw',
        hash,
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign', 'verify'],
    );
    return cachedKey;
}

function base64UrlEncode(input: Uint8Array | string): string {
    const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(input: string): Uint8Array<ArrayBuffer> {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/') +
        '='.repeat((4 - (input.length % 4)) % 4);
    const binary = atob(padded);
    const buffer = new ArrayBuffer(binary.length);
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

export function hashPassword(password: string): string {
    return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
    if (!hash) {
        return false;
    }
    const normalizedHash = hash.startsWith('$2y$') ? '$2a$' + hash.slice(4) : hash;
    return bcrypt.compareSync(password, normalizedHash);
}

export type TokenPayload = {
    sub: number;
    exp: number;
};

export async function signSessionToken(userId: number, remember = true): Promise<string> {
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const ttlSeconds = remember ? 60 * 60 * 24 * 30 : 60 * 60 * 24;
    const payload = base64UrlEncode(
        JSON.stringify({
            sub: userId,
            exp: Math.floor(Date.now() / 1000) + ttlSeconds,
        }),
    );

    const key = await getHmacKey();
    const signature = new Uint8Array(
        await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${header}.${payload}`)),
    );

    return `${header}.${payload}.${base64UrlEncode(signature)}`;
}

export async function verifySessionToken(token: string): Promise<TokenPayload | null> {
    try {
        const parts = token.split('.');
        if (parts.length !== 3) {
            return null;
        }
        const [header, payload, sig] = parts;
        const key = await getHmacKey();
        const valid = await crypto.subtle.verify(
            'HMAC',
            key,
            base64UrlDecode(sig),
            new TextEncoder().encode(`${header}.${payload}`),
        );

        if (!valid) {
            return null;
        }

        const decoded = JSON.parse(new TextDecoder().decode(base64UrlDecode(payload))) as TokenPayload;
        if (!decoded || typeof decoded.sub !== 'number' || typeof decoded.exp !== 'number') {
            return null;
        }
        if (decoded.exp < Math.floor(Date.now() / 1000)) {
            return null;
        }
        return decoded;
    } catch {
        return null;
    }
}
