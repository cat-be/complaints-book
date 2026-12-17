export const TYPE_LABELS: Record<string, string> = {
    complaint: 'Жалоба',
    suggestion: 'Предложение',
};

export const STATUS_LABELS: Record<string, string> = {
    new: 'Новая',
    reviewing: 'На рассмотрении',
    needs_clarification: 'Требует уточнения',
    transferred: 'Передано',
    in_progress: 'В работе',
    approved: 'Одобрено',
    resolved: 'Решено',
    rejected: 'Отклонено',
    archived: 'Архивировано',
};

export const STATUS_OPTIONS = Object.entries(STATUS_LABELS).map(([value, label]) => ({
    value,
    label,
}));

const MONTHS_SHORT_RU = [
    'янв', 'фев', 'мар', 'апр', 'мая', 'июн',
    'июл', 'авг', 'сен', 'окт', 'ноя', 'дек',
];

function getMoscowParts(dateInput: Date | string | null | undefined) {
    if (!dateInput) return null;
    const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    if (Number.isNaN(d.getTime())) return null;

    const fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Moscow',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]));
    const day = Number(parts.day);
    const month = MONTHS_SHORT_RU[Number(parts.month) - 1] ?? '';
    const year = parts.year;
    const hour = parts.hour === '24' ? '00' : parts.hour;
    const minute = parts.minute;
    return { day, month, year, hour, minute };
}

export function formatDayMonth(dateInput: Date | string | null | undefined): string {
    const p = getMoscowParts(dateInput);
    if (!p) return '';
    return `${p.day} ${p.month}`;
}

export function formatDayMonthTime(dateInput: Date | string | null | undefined): string {
    const p = getMoscowParts(dateInput);
    if (!p) return '';
    return `${p.day} ${p.month}, ${p.hour}:${p.minute}`;
}

export function formatFullDateTime(dateInput: Date | string | null | undefined): string {
    const p = getMoscowParts(dateInput);
    if (!p) return '';
    return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute}`;
}

export function formatFullDate(dateInput: Date | string | null | undefined): string {
    const p = getMoscowParts(dateInput);
    if (!p) return '';
    return `${p.day} ${p.month} ${p.year}`;
}

export type DbUser = {
    id: number;
    nickname: string;
    character_id: string;
    role: 'user' | 'coauthor' | 'admin';
    can_create_submissions: boolean;
    can_comment: boolean;
    muted_until: Date | string | null;
    mute_reason: string | null;
    password: string;
    created_at: Date | string | null;
    updated_at: Date | string | null;
};

export function isAdmin(user: DbUser | null): boolean {
    return user?.role === 'admin';
}

export function isModerator(user: DbUser | null): boolean {
    return user?.role === 'coauthor' || user?.role === 'admin';
}

export function isMuted(user: DbUser | null): boolean {
    if (!user?.muted_until) return false;
    const until = new Date(user.muted_until);
    return !Number.isNaN(until.getTime()) && until.getTime() > Date.now();
}

export function canCreateSubmissions(user: DbUser | null): boolean {
    return Boolean(user && user.can_create_submissions && !isMuted(user));
}

export function canComment(user: DbUser | null): boolean {
    return Boolean(user && user.can_comment && !isMuted(user));
}

export function restrictionMessage(user: DbUser): string {
    const parts = ['Доступ к публикации ограничен.'];
    if (isMuted(user) && user.muted_until) {
        parts.push(`Мут до ${formatFullDateTime(user.muted_until)}.`);
    }
    if (user.mute_reason) {
        parts.push(`Причина: ${user.mute_reason}`);
    }
    return parts.join(' ');
}

export function serializeUser(user: DbUser) {
    return {
        id: Number(user.id),
        nickname: user.nickname,
        character_id: user.character_id,
        role: user.role,
        can_create_submissions: Boolean(user.can_create_submissions),
        can_comment: Boolean(user.can_comment),
        is_muted: isMuted(user),
        muted_until_formatted: user.muted_until ? formatFullDateTime(user.muted_until) : null,
        mute_reason: user.mute_reason,
        created_at: user.created_at ? new Date(user.created_at).toISOString() : '',
        updated_at: user.updated_at ? new Date(user.updated_at).toISOString() : '',
    };
}

const RU_TRANSLIT: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh',
    з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
    п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts',
    ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

export function slugifyRu(text: string): string {
    const lower = text.trim().toLowerCase();
    let out = '';
    for (const ch of lower) {
        if (ch in RU_TRANSLIT) {
            out += RU_TRANSLIT[ch];
        } else if (/[a-z0-9]/.test(ch)) {
            out += ch;
        } else {
            out += '-';
        }
    }
    return out.replace(/-+/g, '-').replace(/^-|-$/g, '') || 'category';
}

export function parseJsonField<T>(val: unknown): T | null {
    if (val === null || val === undefined) return null;
    if (typeof val === 'string') {
        try {
            return JSON.parse(val) as T;
        } catch {
            return null;
        }
    }
    return val as T;
}

export function serializeLog(row: {
    id: number | string;
    action: string;
    target_type: string;
    target_id: number | string;
    reason: string | null;
    metadata: unknown;
    actor_nickname: string | null;
    created_at: Date | string | null;
}) {
    const meta = parseJsonField<Record<string, unknown>>(row.metadata) ?? {};
    const targetId = Number(row.target_id);
    const oldStatus = typeof meta.old_status === 'string' ? meta.old_status : '';
    const newStatus = typeof meta.new_status === 'string' ? meta.new_status : '';

    let summary = `${row.action} (${row.target_type} #${targetId})`;
    switch (row.action) {
        case 'submission.status_changed':
            summary = `изменил(а) статус обращения №${targetId}: ${STATUS_LABELS[oldStatus] ?? (oldStatus || '—')} → ${STATUS_LABELS[newStatus] ?? (newStatus || '—')}`;
            break;
        case 'submission.discussion_opened':
            summary = `открыл(а) обсуждение обращения №${targetId}`;
            break;
        case 'submission.discussion_closed':
            summary = `закрыл(а) обсуждение обращения №${targetId}`;
            break;
        case 'comment.deleted':
            summary = `удалил(а) комментарий #${targetId}`;
            break;
        case 'report.reviewed':
            summary = `отметил(а) жалобу #${targetId} как рассмотренную`;
            break;
        case 'report.dismissed':
            summary = `отклонил(а) жалобу #${targetId}`;
            break;
        case 'report.replied':
            summary = `ответил(а) на жалобу #${targetId}`;
            break;
        case 'category.created':
            summary = `создал(а) сферу «${String(meta.name ?? `#${targetId}`)}»`;
            break;
        case 'category.updated':
            summary = `обновил(а) сферу «${String(meta.name ?? `#${targetId}`)}» (${meta.is_active === false ? 'отключена' : 'включена'})`;
            break;
        case 'user.updated':
            summary = `обновил(а) пользователя #${targetId} (${String(meta.old_nickname ?? '—')} → ${String(meta.new_nickname ?? '—')}, роль: ${String(meta.old_role ?? '—')} → ${String(meta.new_role ?? '—')})`;
            break;
        case 'user.restrictions_updated':
            summary = `изменил(а) ограничения пользователя ${String(meta.nickname ?? `#${targetId}`)}`;
            break;
        case 'user.password_reset':
            summary = `сбросил(а) пароль пользователя ${String(meta.nickname ?? `#${targetId}`)}`;
            break;
        case 'user.deleted':
            summary = `удалил(а) аккаунт ${String(meta.nickname ?? `#${targetId}`)}`;
            break;
    }

    return {
        id: Number(row.id),
        actor_nickname: row.actor_nickname ?? 'Система',
        summary,
        reason: row.reason ?? null,
        created_at_formatted: formatFullDateTime(row.created_at),
    };
}

export function randomPassword(length = 12): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    let result = '';
    for (let i = 0; i < length; i++) {
        result += chars[bytes[i] % chars.length];
    }
    return result;
}
