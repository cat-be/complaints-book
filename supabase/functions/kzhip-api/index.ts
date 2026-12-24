import { sql } from './db.ts';
import { hashPassword, signSessionToken, verifyPassword, verifySessionToken } from './crypto.ts';
import { verifyCatWarCharacter } from './catwar.ts';
import { containsProhibitedContent, PROHIBITED_CONTENT_MESSAGE } from './filter.ts';
import {
    canComment,
    canCreateSubmissions,
    DbUser,
    formatDayMonth,
    formatDayMonthTime,
    formatFullDate,
    formatFullDateTime,
    isAdmin,
    isModerator,
    parseJsonField,
    randomPassword,
    restrictionMessage,
    serializeLog,
    serializeUser,
    slugifyRu,
    STATUS_LABELS,
    STATUS_OPTIONS,
    TYPE_LABELS,
} from './helpers.ts';
import { ensureEvidenceBucket, EVIDENCE_BUCKET, getSupabaseAdmin } from './storage.ts';

const CORS_HEADERS: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-kzhip-token',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Max-Age': '86400',
};

function json(data: unknown, status = 200): Response {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            ...CORS_HEADERS,
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
        },
    });
}

function validationError(errors: Record<string, string[]>, status = 422): Response {
    const firstMessage = Object.values(errors)[0]?.[0] ?? 'Ошибка проверки данных.';
    return json({ message: firstMessage, errors }, status);
}

function errorResponse(message: string, status = 400): Response {
    return json({ message }, status);
}

async function parseBody(req: Request): Promise<Record<string, unknown>> {
    try {
        const data = await req.json();
        return typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
    } catch {
        return {};
    }
}

async function getAuthUser(req: Request): Promise<DbUser | null> {
    let token = req.headers.get('x-kzhip-token')?.trim() ?? '';
    if (!token && req.method.toUpperCase() === 'GET') {
        token = new URL(req.url).searchParams.get('_t')?.trim() ?? '';
    }
    if (!token) {
        return null;
    }

    const payload = await verifySessionToken(token);
    if (!payload) {
        return null;
    }

    const rows = await sql<DbUser[]>`
        SELECT * FROM kzhip.users WHERE id = ${payload.sub} LIMIT 1
    `;
    return rows[0] ?? null;
}

async function getNotificationsState(userId: number) {
    const [countRows, items] = await Promise.all([
        sql<{ cnt: string }[]>`
            SELECT COUNT(*)::text AS cnt
            FROM kzhip.user_notifications
            WHERE user_id = ${userId} AND read_at IS NULL
        `,
        sql<{
            id: number;
            type: string;
            submission_id: number | null;
            report_id: number | null;
            submission_title: string;
            actor_name: string;
            is_official: boolean;
            message: string | null;
            read_at: Date | string | null;
            created_at: Date | string | null;
        }[]>`
            SELECT id, type, submission_id, report_id, submission_title, actor_name, is_official, message, read_at, created_at
            FROM kzhip.user_notifications
            WHERE user_id = ${userId}
            ORDER BY created_at DESC
            LIMIT 20
        `,
    ]);

    return {
        unread_count: Number(countRows[0]?.cnt ?? 0),
        items: items.map((n) => ({
            id: Number(n.id),
            type: (n.type || 'comment') as 'comment' | 'comment_reply' | 'report_new' | 'report_reply',
            submission_id: n.submission_id !== null ? Number(n.submission_id) : null,
            report_id: n.report_id !== null ? Number(n.report_id) : null,
            submission_title: n.submission_title,
            actor_name: n.actor_name,
            is_official: Boolean(n.is_official),
            message: n.message ?? null,
            is_read: n.read_at !== null,
            created_at_formatted: formatDayMonthTime(n.created_at),
        })),
    };
}

function serializeComment(
    row: {
        id: number;
        parent_id: number | null;
        author_id: number | null;
        author_nickname: string | null;
        content: string;
        is_official: boolean;
        edited_at: Date | string | null;
        deleted_at: Date | string | null;
        deletion_reason: string | null;
        created_at: Date | string | null;
    },
    viewer: DbUser | null,
    discussionOpen: boolean,
) {
    const isDeleted = row.deleted_at !== null;
    const viewerId = viewer ? Number(viewer.id) : null;
    const authorId = row.author_id !== null ? Number(row.author_id) : null;

    return {
        id: Number(row.id),
        parent_id: row.parent_id !== null ? Number(row.parent_id) : null,
        content: isDeleted ? 'Комментарий удалён модератором.' : row.content,
        is_deleted: isDeleted,
        deletion_reason: isDeleted ? row.deletion_reason : null,
        is_official: !isDeleted && Boolean(row.is_official),
        author_display: isDeleted ? null : (row.author_nickname ?? 'Удалённый аккаунт'),
        can_edit: viewerId !== null && authorId === viewerId && !isDeleted && discussionOpen,
        can_delete: viewer !== null && isModerator(viewer) && !isDeleted,
        edited_at_formatted: row.edited_at ? formatDayMonthTime(row.edited_at) : null,
        created_at_formatted: formatDayMonthTime(row.created_at),
    };
}

function extractRoute(req: Request): string {
    const url = new URL(req.url);
    const pathname = url.pathname;
    const marker = '/kzhip-api';
    const idx = pathname.indexOf(marker);
    let route = idx >= 0 ? pathname.slice(idx + marker.length) : pathname;
    if (!route || route === '') route = '/';
    if (route.length > 1 && route.endsWith('/')) route = route.slice(0, -1);
    return route;
}

const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf']);
const ALLOWED_MIME_TYPES = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'application/pdf',
]);

Deno.serve(async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: CORS_HEADERS });
    }

    const method = req.method.toUpperCase();
    const route = extractRoute(req);

    try {
        // 1. GET /bootstrap (public feed + user/notifications if authenticated)
        if (method === 'GET' && route === '/bootstrap') {
            const viewer = await getAuthUser(req);
            const viewerId = viewer ? Number(viewer.id) : null;

            const [
                submissionsRows,
                activeCategoriesRows,
                sidebarCategoriesRows,
                reactionRows,
                subscriptionRows,
                notifications,
            ] = await Promise.all([
                sql<{
                    id: number;
                    type: string;
                    status: string;
                    title: string;
                    content: string;
                    pros: string | null;
                    cons: string | null;
                    is_anonymous: boolean;
                    author_nickname: string | null;
                    category_id: number | null;
                    category_name: string | null;
                    category_slug: string | null;
                    discussion_open: boolean;
                    created_at: Date | string | null;
                    comments_count: string;
                    positive_count: string;
                    negative_count: string;
                }[]>`
                    SELECT
                        s.id,
                        s.type,
                        s.status,
                        s.title,
                        s.content,
                        s.pros,
                        s.cons,
                        s.is_anonymous,
                        u.nickname AS author_nickname,
                        c.id AS category_id,
                        c.name AS category_name,
                        c.slug AS category_slug,
                        s.discussion_open,
                        s.created_at,
                        (SELECT COUNT(*) FROM kzhip.comments cm WHERE cm.submission_id = s.id)::text AS comments_count,
                        (SELECT COUNT(*) FROM kzhip.reactions r1 WHERE r1.submission_id = s.id AND r1.value = 1)::text AS positive_count,
                        (SELECT COUNT(*) FROM kzhip.reactions r2 WHERE r2.submission_id = s.id AND r2.value = -1)::text AS negative_count
                    FROM kzhip.submissions s
                    LEFT JOIN kzhip.users u ON u.id = s.author_id
                    LEFT JOIN kzhip.categories c ON c.id = s.category_id
                    ORDER BY s.created_at DESC
                `,
                sql<{
                    id: number;
                    name: string;
                    slug: string;
                    description: string | null;
                    sort_order: number;
                }[]>`
                    SELECT id, name, slug, description, sort_order
                    FROM kzhip.categories
                    WHERE is_active = true
                    ORDER BY sort_order ASC, id ASC
                `,
                sql<{
                    id: number;
                    name: string;
                    slug: string;
                    is_active: boolean;
                    submissions_count: string;
                }[]>`
                    SELECT
                        c.id,
                        c.name,
                        c.slug,
                        c.is_active,
                        COUNT(s.id)::text AS submissions_count
                    FROM kzhip.categories c
                    LEFT JOIN kzhip.submissions s ON s.category_id = c.id
                    GROUP BY c.id
                    HAVING c.is_active = true OR COUNT(s.id) > 0
                    ORDER BY c.sort_order ASC, c.id ASC
                `,
                viewerId !== null
                    ? sql<{ submission_id: number; value: number }[]>`
                        SELECT submission_id, value FROM kzhip.reactions WHERE user_id = ${viewerId}
                    `
                    : Promise.resolve([]),
                viewerId !== null
                    ? sql<{ submission_id: number; notify_mode: string }[]>`
                        SELECT submission_id, notify_mode FROM kzhip.submission_subscriptions WHERE user_id = ${viewerId}
                    `
                    : Promise.resolve([]),
                viewerId !== null
                    ? getNotificationsState(viewerId)
                    : Promise.resolve({ unread_count: 0, items: [] }),
            ]);

            const reactionsMap = new Map<number, number>(
                reactionRows.map((r) => [Number(r.submission_id), Number(r.value)]),
            );
            const subsMap = new Map<number, string>(
                subscriptionRows.map((s) => [Number(s.submission_id), s.notify_mode]),
            );

            return json({
                user: viewer ? serializeUser(viewer) : null,
                notifications,
                submissions: submissionsRows.map((s) => {
                    const id = Number(s.id);
                    return {
                        id,
                        type: s.type,
                        type_label: TYPE_LABELS[s.type] ?? s.type,
                        status: s.status,
                        status_label: STATUS_LABELS[s.status] ?? s.status,
                        title: s.title,
                        content: s.content,
                        pros: s.pros,
                        cons: s.cons,
                        is_anonymous: Boolean(s.is_anonymous),
                        author_display: s.is_anonymous ? 'Анонимно' : (s.author_nickname ?? 'Участник'),
                        category: s.category_id !== null
                            ? { id: Number(s.category_id), name: s.category_name ?? '', slug: s.category_slug ?? '' }
                            : null,
                        discussion_open: Boolean(s.discussion_open),
                        positive_count: Number(s.positive_count ?? 0),
                        negative_count: Number(s.negative_count ?? 0),
                        user_reaction: reactionsMap.has(id) ? reactionsMap.get(id)! : null,
                        notify_mode: subsMap.get(id) ?? 'off',
                        comments_count: Number(s.comments_count ?? 0),
                        created_at_formatted: formatDayMonth(s.created_at),
                        created_at_iso: s.created_at ? new Date(s.created_at).toISOString() : null,
                    };
                }),
                activeCategories: activeCategoriesRows.map((c) => ({
                    id: Number(c.id),
                    name: c.name,
                    slug: c.slug,
                    description: c.description,
                    sort_order: Number(c.sort_order),
                })),
                sidebarCategories: sidebarCategoriesRows.map((c) => ({
                    id: Number(c.id),
                    name: c.name,
                    slug: c.slug,
                    is_active: Boolean(c.is_active),
                    submissions_count: Number(c.submissions_count ?? 0),
                })),
                statusOptions: STATUS_OPTIONS,
            });
        }

        // 2. Auth: login / register / me
        if (method === 'POST' && route === '/auth/login') {
            const body = await parseBody(req);
            const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';
            const password = typeof body.password === 'string' ? body.password : '';
            const remember = Boolean(body.remember ?? true);

            if (!nickname || !password) {
                return validationError({ nickname: ['Укажите имя и пароль.'] });
            }

            const rows = await sql<DbUser[]>`
                SELECT * FROM kzhip.users WHERE LOWER(nickname) = ${nickname.toLowerCase()} LIMIT 1
            `;
            const user = rows[0];

            if (!user || !verifyPassword(password, user.password)) {
                return validationError({ nickname: ['Неверное имя или пароль.'] });
            }

            const token = await signSessionToken(Number(user.id), remember);
            const notifications = await getNotificationsState(Number(user.id));

            return json({
                token,
                user: serializeUser(user),
                notifications,
            });
        }

        if (method === 'POST' && route === '/auth/register') {
            const body = await parseBody(req);
            const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';
            const characterId = typeof body.character_id === 'string' ? body.character_id.trim() : '';
            const password = typeof body.password === 'string' ? body.password : '';
            const passwordConfirmation = typeof body.password_confirmation === 'string' ? body.password_confirmation : '';

            const errors: Record<string, string[]> = {};

            if (!nickname) {
                errors.nickname = ['Укажите имя.'];
            } else if (nickname.length < 2) {
                errors.nickname = ['Имя должно содержать минимум 2 символа.'];
            } else if (nickname.length > 32) {
                errors.nickname = ['Имя не должно быть длиннее 32 символов.'];
            }

            if (!characterId) {
                errors.character_id = ['Укажите ID персонажа.'];
            } else if (characterId.length > 64) {
                errors.character_id = ['ID персонажа не должен быть длиннее 64 символов.'];
            } else if (!/^\d{1,12}$/.test(characterId)) {
                errors.character_id = ['ID персонажа должен состоять только из цифр (например, 1080554).'];
            }

            if (!password) {
                errors.password = ['Введите пароль.'];
            } else if (password.length < 8) {
                errors.password = ['Пароль должен содержать минимум 8 символов.'];
            } else if (password !== passwordConfirmation) {
                errors.password = ['Пароли не совпадают.'];
            }

            if (Object.keys(errors).length > 0) {
                return validationError(errors);
            }

            const [existingNickname, existingCharId] = await Promise.all([
                sql<{ id: number }[]>`
                    SELECT id FROM kzhip.users WHERE LOWER(nickname) = ${nickname.toLowerCase()} LIMIT 1
                `,
                sql<{ id: number }[]>`
                    SELECT id FROM kzhip.users WHERE character_id = ${characterId} LIMIT 1
                `,
            ]);

            if (existingNickname.length > 0) {
                return validationError({ nickname: ['Это имя уже занято.'] });
            }

            if (existingCharId.length > 0) {
                return validationError({ character_id: ['Этот ID персонажа уже зарегистрирован.'] });
            }

            const verification = await verifyCatWarCharacter(characterId);
            if (!verification.valid) {
                return validationError({
                    character_id: [verification.message ?? 'Не удалось проверить персонажа на CatWar.'],
                });
            }

            const passwordHash = hashPassword(password);
            const inserted = await sql<DbUser[]>`
                INSERT INTO kzhip.users (
                    nickname, character_id, role, can_create_submissions, can_comment, password, created_at, updated_at
                ) VALUES (
                    ${nickname}, ${characterId}, 'user', true, true, ${passwordHash}, NOW(), NOW()
                )
                RETURNING *
            `;

            const newUser = inserted[0];
            const token = await signSessionToken(Number(newUser.id), true);

            return json(
                {
                    token,
                    user: serializeUser(newUser),
                    notifications: { unread_count: 0, items: [] },
                },
                201,
            );
        }

        if (method === 'GET' && route === '/auth/me') {
            const viewer = await getAuthUser(req);
            if (!viewer) {
                return json({ user: null, notifications: { unread_count: 0, items: [] } });
            }
            const notifications = await getNotificationsState(Number(viewer.id));
            return json({ user: serializeUser(viewer), notifications });
        }

        // 3. Settings (profile / password)
        if (method === 'PATCH' && route === '/settings/profile') {
            const user = await getAuthUser(req);
            if (!user) return errorResponse('Требуется авторизация.', 401);

            const body = await parseBody(req);
            const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';

            if (nickname.length < 2) {
                return validationError({ nickname: ['Имя должно содержать минимум 2 символа.'] });
            }
            if (nickname.length > 32) {
                return validationError({ nickname: ['Имя не должно быть длиннее 32 символов.'] });
            }

            const dup = await sql<{ id: number }[]>`
                SELECT id FROM kzhip.users
                WHERE LOWER(nickname) = ${nickname.toLowerCase()} AND id != ${user.id}
                LIMIT 1
            `;
            if (dup.length > 0) {
                return validationError({ nickname: ['Это имя уже занято.'] });
            }

            const updated = await sql<DbUser[]>`
                UPDATE kzhip.users SET nickname = ${nickname}, updated_at = NOW()
                WHERE id = ${user.id}
                RETURNING *
            `;

            return json({
                message: 'Профиль обновлён.',
                user: serializeUser(updated[0]),
            });
        }

        if (method === 'DELETE' && route === '/settings/profile') {
            const user = await getAuthUser(req);
            if (!user) return errorResponse('Требуется авторизация.', 401);

            const body = await parseBody(req);
            const password = typeof body.password === 'string' ? body.password : '';
            if (!verifyPassword(password, user.password)) {
                return validationError({ password: ['Неверный текущий пароль.'] });
            }

            await sql`DELETE FROM kzhip.users WHERE id = ${user.id}`;
            return json({ ok: true, message: 'Аккаунт удалён.' });
        }

        if (method === 'PUT' && route === '/settings/password') {
            const user = await getAuthUser(req);
            if (!user) return errorResponse('Требуется авторизация.', 401);

            const body = await parseBody(req);
            const currentPassword = typeof body.current_password === 'string' ? body.current_password : '';
            const password = typeof body.password === 'string' ? body.password : '';
            const passwordConfirmation = typeof body.password_confirmation === 'string' ? body.password_confirmation : '';

            if (!verifyPassword(currentPassword, user.password)) {
                return validationError({ current_password: ['Неверный текущий пароль.'] });
            }
            if (password.length < 8) {
                return validationError({ password: ['Пароль должен содержать минимум 8 символов.'] });
            }
            if (password !== passwordConfirmation) {
                return validationError({ password: ['Пароли не совпадают.'] });
            }

            const hash = hashPassword(password);
            await sql`
                UPDATE kzhip.users SET password = ${hash}, updated_at = NOW() WHERE id = ${user.id}
            `;

            return json({ message: 'Пароль обновлён.' });
        }

        // 4. Submissions: GET /submissions/:id
        const showMatch = route.match(/^\/submissions\/(\d+)$/);
        if (method === 'GET' && showMatch) {
            const submissionId = Number(showMatch[1]);
            const viewer = await getAuthUser(req);
            const viewerId = viewer ? Number(viewer.id) : null;

            const subRows = await sql<{
                id: number;
                author_id: number | null;
                category_id: number | null;
                type: string;
                status: string;
                title: string;
                content: string;
                pros: string | null;
                cons: string | null;
                evidence: string | null;
                evidence_files: unknown;
                is_anonymous: boolean;
                discussion_open: boolean;
                created_at: Date | string | null;
                author_nickname: string | null;
                category_name: string | null;
                category_slug: string | null;
                positive_count: string;
                negative_count: string;
            }[]>`
                SELECT
                    s.*,
                    u.nickname AS author_nickname,
                    c.name AS category_name,
                    c.slug AS category_slug,
                    (SELECT COUNT(*) FROM kzhip.reactions r1 WHERE r1.submission_id = s.id AND r1.value = 1)::text AS positive_count,
                    (SELECT COUNT(*) FROM kzhip.reactions r2 WHERE r2.submission_id = s.id AND r2.value = -1)::text AS negative_count
                FROM kzhip.submissions s
                LEFT JOIN kzhip.users u ON u.id = s.author_id
                LEFT JOIN kzhip.categories c ON c.id = s.category_id
                WHERE s.id = ${submissionId}
                LIMIT 1
            `;

            const submission = subRows[0];
            if (!submission) {
                return errorResponse('Обращение не найдено.', 404);
            }

            const isSuggestion = submission.type === 'suggestion';
            const canViewEvidence = viewer !== null && (
                Number(viewer.id) === Number(submission.author_id) || isModerator(viewer)
            );
            const canViewFiles = isSuggestion || canViewEvidence;

            const [historyRows, commentsRows, reactionRows, subRows2] = await Promise.all([
                sql<{
                    id: number;
                    old_status: string | null;
                    new_status: string;
                    reason: string | null;
                    changer_nickname: string | null;
                    created_at: Date | string | null;
                }[]>`
                    SELECT h.id, h.old_status, h.new_status, h.reason, u.nickname AS changer_nickname, h.created_at
                    FROM kzhip.status_history h
                    LEFT JOIN kzhip.users u ON u.id = h.changed_by
                    WHERE h.submission_id = ${submissionId}
                    ORDER BY h.created_at ASC, h.id ASC
                `,
                sql<{
                    id: number;
                    parent_id: number | null;
                    author_id: number | null;
                    author_nickname: string | null;
                    content: string;
                    is_official: boolean;
                    edited_at: Date | string | null;
                    deleted_at: Date | string | null;
                    deletion_reason: string | null;
                    created_at: Date | string | null;
                }[]>`
                    SELECT c.id, c.parent_id, c.author_id, u.nickname AS author_nickname,
                           c.content, c.is_official, c.edited_at, c.deleted_at, c.deletion_reason, c.created_at
                    FROM kzhip.comments c
                    LEFT JOIN kzhip.users u ON u.id = c.author_id
                    WHERE c.submission_id = ${submissionId}
                    ORDER BY c.created_at ASC, c.id ASC
                `,
                viewerId !== null
                    ? sql<{ value: number }[]>`
                        SELECT value FROM kzhip.reactions WHERE submission_id = ${submissionId} AND user_id = ${viewerId} LIMIT 1
                    `
                    : Promise.resolve([]),
                viewerId !== null
                    ? sql<{ notify_mode: string }[]>`
                        SELECT notify_mode FROM kzhip.submission_subscriptions WHERE submission_id = ${submissionId} AND user_id = ${viewerId} LIMIT 1
                    `
                    : Promise.resolve([]),
            ]);

            const rawFiles = parseJsonField<
                Array<{ path: string; original_name?: string; mime_type?: string; size?: number }>
            >(submission.evidence_files);

            const skipFiles = new URL(req.url).searchParams.get('skip_files') === '1';
            const evidenceFiles: Array<{
                index: number;
                name: string;
                mime_type: string;
                size: number;
                url: string;
            }> = [];

            if (!skipFiles && canViewFiles && Array.isArray(rawFiles) && rawFiles.length > 0) {
                const admin = getSupabaseAdmin();
                const signedResults = await Promise.all(
                    rawFiles.map(async (file, idx) => {
                        if (!file?.path) return null;
                        const { data: signed } = await admin.storage
                            .from(EVIDENCE_BUCKET)
                            .createSignedUrl(file.path, 3600);
                        if (!signed?.signedUrl) return null;
                        return {
                            index: idx,
                            name: file.original_name ?? 'Файл',
                            mime_type: file.mime_type ?? 'application/octet-stream',
                            size: Number(file.size ?? 0),
                            url: signed.signedUrl,
                        };
                    }),
                );
                for (const item of signedResults) {
                    if (item) evidenceFiles.push(item);
                }
            }

            const discussionOpen = Boolean(submission.discussion_open);

            return json({
                id: Number(submission.id),
                type: submission.type,
                type_label: TYPE_LABELS[submission.type] ?? submission.type,
                status: submission.status,
                status_label: STATUS_LABELS[submission.status] ?? submission.status,
                title: submission.title,
                content: submission.content,
                pros: submission.pros,
                cons: submission.cons,
                is_anonymous: Boolean(submission.is_anonymous),
                author_display: submission.is_anonymous
                    ? 'Анонимно'
                    : (submission.author_nickname ?? 'Участник'),
                category: submission.category_id !== null
                    ? {
                        id: Number(submission.category_id),
                        name: submission.category_name ?? '',
                        slug: submission.category_slug ?? '',
                    }
                    : null,
                discussion_open: discussionOpen,
                positive_count: Number(submission.positive_count ?? 0),
                negative_count: Number(submission.negative_count ?? 0),
                user_reaction: reactionRows[0] ? Number(reactionRows[0].value) : null,
                notify_mode: subRows2[0]?.notify_mode ?? 'off',
                created_at_formatted: formatFullDateTime(submission.created_at),
                can_view_evidence: canViewEvidence,
                evidence: canViewEvidence ? submission.evidence : null,
                evidence_files: evidenceFiles,
                has_evidence: Boolean(submission.evidence || (Array.isArray(rawFiles) && rawFiles.length > 0)),
                status_history: historyRows.map((h) => ({
                    id: Number(h.id),
                    old_status_label: h.old_status ? (STATUS_LABELS[h.old_status] ?? h.old_status) : null,
                    new_status_label: STATUS_LABELS[h.new_status] ?? h.new_status,
                    reason: h.reason,
                    changed_by: h.changer_nickname,
                    created_at_formatted: formatDayMonthTime(h.created_at),
                })),
                comments: commentsRows.map((c) => serializeComment(c, viewer, discussionOpen)),
            });
        }

        // 5. POST /submissions (JSON or multipart/form-data)
        if (method === 'POST' && route === '/submissions') {
            const user = await getAuthUser(req);
            if (!user) return errorResponse('Требуется авторизация.', 401);
            if (!canCreateSubmissions(user)) {
                return errorResponse(restrictionMessage(user), 403);
            }

            if (!isModerator(user)) {
                const latestRows = await sql<{ created_at: Date | string }[]>`
                    SELECT created_at FROM kzhip.submissions
                    WHERE author_id = ${user.id}
                    ORDER BY created_at DESC LIMIT 1
                `;
                if (latestRows[0]?.created_at) {
                    const diffMs = Date.now() - new Date(latestRows[0].created_at).getTime();
                    const cooldownMs = 30 * 60 * 1000;
                    if (diffMs >= 0 && diffMs < cooldownMs) {
                        const minutes = Math.max(1, Math.ceil((cooldownMs - diffMs) / 60000));
                        return validationError({
                            cooldown: [`Новое обращение можно создавать раз в 30 минут. Подождите ещё ${minutes} мин.`],
                        });
                    }
                }
            }

            const contentType = req.headers.get('content-type') ?? '';
            let type = '';
            let categoryId = 0;
            let isAnonymous = true;
            let title = '';
            let content = '';
            let pros: string | null = null;
            let cons: string | null = null;
            let evidence: string | null = null;
            const uploadedFiles: File[] = [];

            if (contentType.includes('multipart/form-data')) {
                const form = await req.formData();
                type = String(form.get('type') ?? '').trim();
                categoryId = Number(form.get('category_id') ?? 0);
                const anonVal = String(form.get('is_anonymous') ?? '1').toLowerCase();
                isAnonymous = anonVal === '1' || anonVal === 'true';
                title = String(form.get('title') ?? '').trim();
                content = String(form.get('content') ?? '').trim();
                pros = String(form.get('pros') ?? '').trim() || null;
                cons = String(form.get('cons') ?? '').trim() || null;
                evidence = String(form.get('evidence') ?? '').trim() || null;

                for (const [key, val] of form.entries()) {
                    if ((key === 'evidence_files' || key === 'evidence_files[]') && val instanceof File && val.size > 0) {
                        uploadedFiles.push(val);
                    }
                }
            } else {
                const body = await parseBody(req);
                type = typeof body.type === 'string' ? body.type.trim() : '';
                categoryId = Number(body.category_id ?? 0);
                isAnonymous = Boolean(body.is_anonymous ?? true);
                title = typeof body.title === 'string' ? body.title.trim() : '';
                content = typeof body.content === 'string' ? body.content.trim() : '';
                pros = typeof body.pros === 'string' ? (body.pros.trim() || null) : null;
                cons = typeof body.cons === 'string' ? (body.cons.trim() || null) : null;
                evidence = typeof body.evidence === 'string' ? (body.evidence.trim() || null) : null;
            }

            const errors: Record<string, string[]> = {};
            if (type !== 'complaint' && type !== 'suggestion') {
                errors.type = ['Некорректный тип обращения.'];
            }
            if (!Number.isInteger(categoryId) || categoryId <= 0) {
                errors.category_id = ['Выберите сферу обращения.'];
            } else {
                const catRows = await sql<{ id: number }[]>`
                    SELECT id FROM kzhip.categories WHERE id = ${categoryId} AND is_active = true LIMIT 1
                `;
                if (catRows.length === 0) {
                    errors.category_id = ['Выбранная сфера недоступна или отключена.'];
                }
            }

            if (!title) {
                errors.title = ['Укажите краткий заголовок.'];
            } else if (title.length < 3) {
                errors.title = ['Заголовок должен содержать минимум 3 символа.'];
            } else if (title.length > 180) {
                errors.title = ['Заголовок не должен быть длиннее 180 символов.'];
            } else if (containsProhibitedContent(title)) {
                errors.title = [PROHIBITED_CONTENT_MESSAGE];
            }

            if (!content) {
                errors.content = ['Напишите текст обращения.'];
            } else if (content.length > 20000) {
                errors.content = ['Текст обращения не должен быть длиннее 20000 символов.'];
            } else if (containsProhibitedContent(content)) {
                errors.content = [PROHIBITED_CONTENT_MESSAGE];
            }

            if (pros && pros.length > 5000) {
                errors.pros = ['Поле плюсов не должно быть длиннее 5000 символов.'];
            } else if (containsProhibitedContent(pros)) {
                errors.pros = [PROHIBITED_CONTENT_MESSAGE];
            }

            if (cons && cons.length > 5000) {
                errors.cons = ['Поле минусов не должно быть длиннее 5000 символов.'];
            } else if (containsProhibitedContent(cons)) {
                errors.cons = [PROHIBITED_CONTENT_MESSAGE];
            }

            if (evidence && evidence.length > 1000) {
                errors.evidence = ['Поле доказательств не должно быть длиннее 1000 символов.'];
            } else if (containsProhibitedContent(evidence)) {
                errors.evidence = [PROHIBITED_CONTENT_MESSAGE];
            }

            if (uploadedFiles.length > 5) {
                errors.evidence_files = ['Можно прикрепить не более 5 файлов.'];
            } else {
                for (const file of uploadedFiles) {
                    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
                    const mimeOk = ALLOWED_MIME_TYPES.has(file.type) || ALLOWED_EXTENSIONS.has(ext);
                    if (!mimeOk) {
                        errors.evidence_files = ['Допустимы только изображения (JPG, PNG, WEBP, GIF) и PDF.'];
                        break;
                    }
                    if (file.size > 10 * 1024 * 1024) {
                        errors.evidence_files = ['Размер каждого файла не должен превышать 10 МБ.'];
                        break;
                    }
                }
            }

            if (Object.keys(errors).length > 0) {
                return validationError(errors);
            }

            const storedPaths: string[] = [];
            const evidenceFilesMeta: Array<{
                path: string;
                original_name: string;
                mime_type: string;
                size: number;
            }> = [];

            try {
                if (uploadedFiles.length > 0) {
                    await ensureEvidenceBucket();
                    const admin = getSupabaseAdmin();
                    for (const file of uploadedFiles) {
                        const ext = (file.name.split('.').pop()?.toLowerCase() ?? 'bin').replace(/[^a-z0-9]/g, '') || 'bin';
                        const path = `evidence/${user.id}/${crypto.randomUUID()}.${ext}`;
                        const bytes = new Uint8Array(await file.arrayBuffer());
                        const { error: uploadErr } = await admin.storage
                            .from(EVIDENCE_BUCKET)
                            .upload(path, bytes, {
                                contentType: file.type || 'application/octet-stream',
                                upsert: false,
                            });
                        if (uploadErr) {
                            throw new Error(`Upload failed: ${uploadErr.message}`);
                        }
                        storedPaths.push(path);
                        evidenceFilesMeta.push({
                            path,
                            original_name: file.name,
                            mime_type: file.type || 'application/octet-stream',
                            size: file.size,
                        });
                    }
                }

                const isSuggestion = type === 'suggestion';
                const isComplaint = type === 'complaint';

                const createdId = await sql.begin(async (tx) => {
                    const inserted = await tx<{ id: number }[]>`
                        INSERT INTO kzhip.submissions (
                            author_id, category_id, type, status, title, content,
                            pros, cons, evidence, evidence_files, is_anonymous, discussion_open,
                            created_at, updated_at
                        ) VALUES (
                            ${user.id},
                            ${categoryId},
                            ${type},
                            'new',
                            ${title},
                            ${content},
                            ${isSuggestion ? pros : null},
                            ${isSuggestion ? cons : null},
                            ${isComplaint ? evidence : null},
                            ${evidenceFilesMeta.length > 0 ? tx.json(evidenceFilesMeta) : null},
                            ${isAnonymous},
                            true,
                            NOW(),
                            NOW()
                        )
                        RETURNING id
                    `;
                    const subId = Number(inserted[0].id);

                    await tx`
                        INSERT INTO kzhip.status_history (
                            submission_id, old_status, new_status, changed_by, reason, created_at
                        ) VALUES (
                            ${subId}, NULL, 'new', NULL, 'Обращение создано', NOW()
                        )
                    `;

                    await tx`
                        INSERT INTO kzhip.submission_subscriptions (
                            user_id, submission_id, notify_mode, created_at, updated_at
                        ) VALUES (
                            ${user.id}, ${subId}, 'all', NOW(), NOW()
                        )
                    `;

                    return subId;
                });

                return json({
                    id: createdId,
                    message: 'Обращение успешно опубликовано.',
                }, 201);
            } catch (err) {
                if (storedPaths.length > 0) {
                    const admin = getSupabaseAdmin();
                    await admin.storage.from(EVIDENCE_BUCKET).remove(storedPaths);
                }
                throw err;
            }
        }

        // 6. POST /submissions/:id/reaction
        const reactionMatch = route.match(/^\/submissions\/(\d+)\/reaction$/);
        if (method === 'POST' && reactionMatch) {
            const user = await getAuthUser(req);
            if (!user) return errorResponse('Требуется авторизация.', 401);

            const submissionId = Number(reactionMatch[1]);
            const body = await parseBody(req);
            const value = Number(body.value);
            if (value !== -1 && value !== 1) {
                return validationError({ value: ['Некорректная реакция.'] });
            }

            const existingSub = await sql<{ id: number }[]>`
                SELECT id FROM kzhip.submissions WHERE id = ${submissionId} LIMIT 1
            `;
            if (existingSub.length === 0) return errorResponse('Обращение не найдено.', 404);

            let currentReaction: -1 | 1 | null = null;
            await sql.begin(async (tx) => {
                const existing = await tx<{ id: number; value: number }[]>`
                    SELECT id, value FROM kzhip.reactions
                    WHERE submission_id = ${submissionId} AND user_id = ${user.id} LIMIT 1
                `;
                if (existing[0]) {
                    if (Number(existing[0].value) === value) {
                        await tx`DELETE FROM kzhip.reactions WHERE id = ${existing[0].id}`;
                        currentReaction = null;
                    } else {
                        await tx`
                            UPDATE kzhip.reactions SET value = ${value}, updated_at = NOW()
                            WHERE id = ${existing[0].id}
                        `;
                        currentReaction = value as -1 | 1;
                    }
                } else {
                    await tx`
                        INSERT INTO kzhip.reactions (user_id, submission_id, value, created_at, updated_at)
                        VALUES (${user.id}, ${submissionId}, ${value}, NOW(), NOW())
                    `;
                    currentReaction = value as -1 | 1;
                }
            });

            const counts = await sql<{ pos: string; neg: string }[]>`
                SELECT
                    COUNT(*) FILTER (WHERE value = 1)::text AS pos,
                    COUNT(*) FILTER (WHERE value = -1)::text AS neg
                FROM kzhip.reactions
                WHERE submission_id = ${submissionId}
            `;

            return json({
                positive_count: Number(counts[0]?.pos ?? 0),
                negative_count: Number(counts[0]?.neg ?? 0),
                user_reaction: currentReaction,
            });
        }

        // 7. PATCH /submissions/:id/subscription
        const subscriptionMatch = route.match(/^\/submissions\/(\d+)\/subscription$/);
        if (method === 'PATCH' && subscriptionMatch) {
            const user = await getAuthUser(req);
            if (!user) return errorResponse('Требуется авторизация.', 401);

            const submissionId = Number(subscriptionMatch[1]);
            const body = await parseBody(req);
            const notifyMode = typeof body.notify_mode === 'string' ? body.notify_mode : '';
            if (!['all', 'official', 'off'].includes(notifyMode)) {
                return validationError({ notify_mode: ['Некорректный режим уведомлений.'] });
            }

            await sql`
                INSERT INTO kzhip.submission_subscriptions (user_id, submission_id, notify_mode, created_at, updated_at)
                VALUES (${user.id}, ${submissionId}, ${notifyMode}, NOW(), NOW())
                ON CONFLICT (user_id, submission_id)
                DO UPDATE SET notify_mode = EXCLUDED.notify_mode, updated_at = NOW()
            `;

            const message = notifyMode === 'all'
                ? 'Уведомления включены (все комментарии).'
                : notifyMode === 'official'
                    ? 'Уведомления включены (только ответы верха).'
                    : 'Уведомления для этого обращения отключены.';

            return json({ message, notify_mode: notifyMode });
        }

        // 8. Notifications read
        if (method === 'POST' && route === '/notifications/read-all') {
            const user = await getAuthUser(req);
            if (!user) return errorResponse('Требуется авторизация.', 401);

            await sql`
                UPDATE kzhip.user_notifications
                SET read_at = NOW()
                WHERE user_id = ${user.id} AND read_at IS NULL
            `;
            return json({ ok: true });
        }

        const readOneMatch = route.match(/^\/notifications\/(\d+)\/read$/);
        if (method === 'POST' && readOneMatch) {
            const user = await getAuthUser(req);
            if (!user) return errorResponse('Требуется авторизация.', 401);

            const notifId = Number(readOneMatch[1]);
            const rows = await sql<{ id: number; user_id: number; read_at: Date | null }[]>`
                SELECT id, user_id, read_at FROM kzhip.user_notifications WHERE id = ${notifId} LIMIT 1
            `;
            if (!rows[0]) return errorResponse('Уведомление не найдено.', 404);
            if (Number(rows[0].user_id) !== Number(user.id)) return errorResponse('Доступ запрещён.', 403);

            if (rows[0].read_at === null) {
                await sql`UPDATE kzhip.user_notifications SET read_at = NOW() WHERE id = ${notifId}`;
            }
            return json({ ok: true });
        }

        // 9. Comments: store, update, delete
        const storeCommentMatch = route.match(/^\/submissions\/(\d+)\/comments$/);
        if (method === 'POST' && storeCommentMatch) {
            const user = await getAuthUser(req);
            if (!user) return errorResponse('Требуется авторизация.', 401);

            const submissionId = Number(storeCommentMatch[1]);
            const subRows = await sql<{ id: number; title: string; discussion_open: boolean }[]>`
                SELECT id, title, discussion_open FROM kzhip.submissions WHERE id = ${submissionId} LIMIT 1
            `;
            const submission = subRows[0];
            if (!submission) return errorResponse('Обращение не найдено.', 404);

            if (!canComment(user)) {
                return errorResponse(restrictionMessage(user), 403);
            }
            if (!submission.discussion_open && !isModerator(user)) {
                return errorResponse('Обсуждение этого обращения закрыто.', 403);
            }

            if (!isModerator(user)) {
                const latestRows = await sql<{ created_at: Date | string }[]>`
                    SELECT created_at FROM kzhip.comments
                    WHERE author_id = ${user.id}
                    ORDER BY created_at DESC LIMIT 1
                `;
                if (latestRows[0]?.created_at) {
                    const diffMs = Date.now() - new Date(latestRows[0].created_at).getTime();
                    const cooldownMs = 60 * 1000;
                    if (diffMs >= 0 && diffMs < cooldownMs) {
                        const seconds = Math.max(1, Math.ceil((cooldownMs - diffMs) / 1000));
                        return validationError({
                            content: [`Комментарии можно отправлять раз в минуту. Подождите ещё ${seconds} сек.`],
                        });
                    }
                }
            }

            const body = await parseBody(req);
            const content = typeof body.content === 'string' ? body.content.trim() : '';
            const parentId = body.parent_id !== null && body.parent_id !== undefined ? Number(body.parent_id) : null;
            const isOfficial = isModerator(user) && Boolean(body.is_official);

            const errors: Record<string, string[]> = {};
            if (!content) {
                errors.content = ['Введите текст комментария.'];
            } else if (content.length > 10000) {
                errors.content = ['Комментарий не должен быть длиннее 10000 символов.'];
            } else if (containsProhibitedContent(content)) {
                errors.content = [PROHIBITED_CONTENT_MESSAGE];
            }

            let parentAuthorId: number | null = null;

            if (parentId !== null) {
                if (!Number.isInteger(parentId) || parentId <= 0) {
                    errors.parent_id = ['Нельзя ответить на этот комментарий.'];
                } else {
                    const pRows = await sql<{ id: number; author_id: number | null }[]>`
                        SELECT id, author_id FROM kzhip.comments
                        WHERE id = ${parentId} AND submission_id = ${submissionId} AND deleted_at IS NULL
                        LIMIT 1
                    `;
                    if (pRows.length === 0) {
                        errors.parent_id = ['Нельзя ответить на этот комментарий.'];
                    } else if (pRows[0].author_id !== null) {
                        parentAuthorId = Number(pRows[0].author_id);
                    }
                }
            }

            if (Object.keys(errors).length > 0) {
                return validationError(errors);
            }

            const inserted = await sql<{
                id: number;
                parent_id: number | null;
                author_id: number | null;
                content: string;
                is_official: boolean;
                edited_at: Date | string | null;
                deleted_at: Date | string | null;
                deletion_reason: string | null;
                created_at: Date | string | null;
            }[]>`
                INSERT INTO kzhip.comments (
                    submission_id, author_id, parent_id, content, is_official, created_at, updated_at
                ) VALUES (
                    ${submissionId}, ${user.id}, ${parentId}, ${content}, ${isOfficial}, NOW(), NOW()
                )
                RETURNING id, parent_id, author_id, content, is_official, edited_at, deleted_at, deletion_reason, created_at
            `;

            const newComment = inserted[0];
            const notifiedUserIds = new Set<number>();

            if (parentAuthorId !== null && parentAuthorId !== Number(user.id)) {
                await sql`
                    INSERT INTO kzhip.user_notifications (
                        user_id, type, submission_id, comment_id, actor_name, submission_title, is_official, created_at
                    ) VALUES (
                        ${parentAuthorId}, 'comment_reply', ${submissionId}, ${newComment.id},
                        ${user.nickname}, ${submission.title.slice(0, 180)}, ${isOfficial}, NOW()
                    )
                `;
                notifiedUserIds.add(parentAuthorId);
            }

            const subscribers = await sql<{ user_id: number; notify_mode: string }[]>`
                SELECT user_id, notify_mode
                FROM kzhip.submission_subscriptions
                WHERE submission_id = ${submissionId}
                  AND user_id != ${user.id}
                  AND notify_mode != 'off'
            `;

            for (const sub of subscribers) {
                const subUserId = Number(sub.user_id);
                if (notifiedUserIds.has(subUserId)) {
                    continue;
                }
                if (sub.notify_mode === 'official' && !isOfficial) {
                    continue;
                }
                await sql`
                    INSERT INTO kzhip.user_notifications (
                        user_id, type, submission_id, comment_id, actor_name, submission_title, is_official, created_at
                    ) VALUES (
                        ${subUserId}, 'comment', ${submissionId}, ${newComment.id},
                        ${user.nickname}, ${submission.title.slice(0, 180)}, ${isOfficial}, NOW()
                    )
                `;
                notifiedUserIds.add(subUserId);
            }

            return json(
                {
                    message: isOfficial ? 'Официальный ответ добавлен.' : 'Комментарий добавлен.',
                    comment: serializeComment(
                        { ...newComment, author_nickname: user.nickname },
                        user,
                        Boolean(submission.discussion_open),
                    ),
                },
                201,
            );
        }

        const commentMatch = route.match(/^\/comments\/(\d+)$/);
        if (method === 'PATCH' && commentMatch) {
            const user = await getAuthUser(req);
            if (!user) return errorResponse('Требуется авторизация.', 401);
            if (!canComment(user)) return errorResponse(restrictionMessage(user), 403);

            const commentId = Number(commentMatch[1]);
            const rows = await sql<{
                id: number;
                submission_id: number;
                parent_id: number | null;
                author_id: number | null;
                content: string;
                is_official: boolean;
                edited_at: Date | string | null;
                deleted_at: Date | string | null;
                deletion_reason: string | null;
                created_at: Date | string | null;
                discussion_open: boolean;
            }[]>`
                SELECT c.*, s.discussion_open
                FROM kzhip.comments c
                JOIN kzhip.submissions s ON s.id = c.submission_id
                WHERE c.id = ${commentId}
                LIMIT 1
            `;
            const comment = rows[0];
            if (!comment) return errorResponse('Комментарий не найден.', 404);
            if (Number(comment.author_id) !== Number(user.id) || comment.deleted_at !== null) {
                return errorResponse('Вы можете редактировать только свои комментарии.', 403);
            }
            if (!comment.discussion_open) {
                return errorResponse('Обсуждение закрыто.', 403);
            }

            const body = await parseBody(req);
            const content = typeof body.content === 'string' ? body.content.trim() : '';
            if (!content) {
                return validationError({ content: ['Введите текст комментария.'] });
            }
            if (content.length > 10000) {
                return validationError({ content: ['Комментарий не должен быть длиннее 10000 символов.'] });
            }
            if (containsProhibitedContent(content)) {
                return validationError({ content: [PROHIBITED_CONTENT_MESSAGE] });
            }

            const updated = await sql<{
                id: number;
                parent_id: number | null;
                author_id: number | null;
                content: string;
                is_official: boolean;
                edited_at: Date | string | null;
                deleted_at: Date | string | null;
                deletion_reason: string | null;
                created_at: Date | string | null;
            }[]>`
                UPDATE kzhip.comments
                SET content = ${content}, edited_at = NOW(), updated_at = NOW()
                WHERE id = ${commentId}
                RETURNING id, parent_id, author_id, content, is_official, edited_at, deleted_at, deletion_reason, created_at
            `;

            return json({
                message: 'Комментарий обновлён.',
                comment: serializeComment(
                    { ...updated[0], author_nickname: user.nickname },
                    user,
                    Boolean(comment.discussion_open),
                ),
            });
        }

        if (method === 'DELETE' && commentMatch) {
            const actor = await getAuthUser(req);
            if (!actor) return errorResponse('Требуется авторизация.', 401);
            if (!isModerator(actor)) return errorResponse('Доступ запрещён.', 403);

            const commentId = Number(commentMatch[1]);
            const rows = await sql<{
                id: number;
                submission_id: number;
                deleted_at: Date | string | null;
                discussion_open: boolean;
            }[]>`
                SELECT c.id, c.submission_id, c.deleted_at, s.discussion_open
                FROM kzhip.comments c
                JOIN kzhip.submissions s ON s.id = c.submission_id
                WHERE c.id = ${commentId}
                LIMIT 1
            `;
            const comment = rows[0];
            if (!comment || comment.deleted_at !== null) {
                return errorResponse('Комментарий уже удалён или не найден.', 404);
            }

            const body = await parseBody(req);
            const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
            if (!reason) {
                return validationError({ reason: ['Укажите причину удаления комментария.'] });
            }
            if (reason.length < 3) {
                return validationError({ reason: ['Причина должна содержать минимум 3 символа.'] });
            }
            if (reason.length > 500) {
                return validationError({ reason: ['Причина не должна быть длиннее 500 символов.'] });
            }

            const deletedRow = await sql.begin(async (tx) => {
                const upd = await tx<{
                    id: number;
                    parent_id: number | null;
                    author_id: number | null;
                    content: string;
                    is_official: boolean;
                    edited_at: Date | string | null;
                    deleted_at: Date | string | null;
                    deletion_reason: string | null;
                    created_at: Date | string | null;
                }[]>`
                    UPDATE kzhip.comments
                    SET deleted_at = NOW(), deleted_by = ${actor.id}, deletion_reason = ${reason}, updated_at = NOW()
                    WHERE id = ${commentId}
                    RETURNING id, parent_id, author_id, content, is_official, edited_at, deleted_at, deletion_reason, created_at
                `;

                await tx`
                    INSERT INTO kzhip.moderation_logs (
                        actor_id, action, target_type, target_id, reason, metadata, created_at
                    ) VALUES (
                        ${actor.id}, 'comment.deleted', 'comment', ${commentId}, ${reason},
                        ${tx.json({ submission_id: Number(comment.submission_id) })}, NOW()
                    )
                `;

                return upd[0];
            });

            return json({
                message: 'Комментарий удалён.',
                comment: serializeComment(
                    { ...deletedRow, author_nickname: null },
                    actor,
                    Boolean(comment.discussion_open),
                ),
            });
        }

        // 10. POST /reports
        if (method === 'POST' && route === '/reports') {
            const user = await getAuthUser(req);
            if (!user) return errorResponse('Требуется авторизация.', 401);

            const body = await parseBody(req);
            const type = typeof body.reportable_type === 'string' ? body.reportable_type : '';
            const targetId = Number(body.reportable_id ?? 0);
            const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

            const errors: Record<string, string[]> = {};
            if (type !== 'submission' && type !== 'comment') {
                errors.reportable_type = ['Некорректный тип жалобы.'];
            }
            if (!Number.isInteger(targetId) || targetId <= 0) {
                errors.reportable_id = ['Не указан идентификатор объекта.'];
            }
            if (!reason) {
                errors.reason = ['Опишите причину жалобы.'];
            } else if (reason.length < 5) {
                errors.reason = ['Причина должна содержать минимум 5 символов.'];
            } else if (reason.length > 1000) {
                errors.reason = ['Причина не должна быть длиннее 1000 символов.'];
            }

            if (Object.keys(errors).length > 0) {
                return validationError(errors);
            }

            let targetSubmissionId: number | null = null;
            let notifTitle = '';

            if (type === 'submission') {
                const subTarget = await sql<{ id: number; title: string }[]>`
                    SELECT id, title FROM kzhip.submissions WHERE id = ${targetId} LIMIT 1
                `;
                if (subTarget.length === 0) {
                    return validationError({ reason: ['Объект для жалобы не найден или уже удалён.'] });
                }
                targetSubmissionId = Number(subTarget[0].id);
                notifTitle = `Обращение №${targetSubmissionId}: ${subTarget[0].title}`.slice(0, 180);
            } else {
                const comTarget = await sql<{ id: number; submission_id: number; content: string }[]>`
                    SELECT id, submission_id, content FROM kzhip.comments
                    WHERE id = ${targetId} AND deleted_at IS NULL LIMIT 1
                `;
                if (comTarget.length === 0) {
                    return validationError({ reason: ['Объект для жалобы не найден или уже удалён.'] });
                }
                targetSubmissionId = Number(comTarget[0].submission_id);
                const snippet = comTarget[0].content.replace(/\s+/g, ' ').trim();
                notifTitle = `Комментарий: ${snippet}`.slice(0, 180);
            }

            const alreadyRows = await sql<{ id: number }[]>`
                SELECT id FROM kzhip.content_reports
                WHERE reporter_id = ${user.id}
                  AND reportable_type = ${type}
                  AND reportable_id = ${targetId}
                  AND status = 'open'
                LIMIT 1
            `;
            if (alreadyRows.length > 0) {
                return validationError({
                    reason: ['Вы уже отправили жалобу на это сообщение. Она ожидает рассмотрения.'],
                });
            }

            const insertedReport = await sql<{ id: number }[]>`
                INSERT INTO kzhip.content_reports (
                    reporter_id, reportable_type, reportable_id, reason, status, created_at, updated_at
                ) VALUES (
                    ${user.id}, ${type}, ${targetId}, ${reason}, 'open', NOW(), NOW()
                )
                RETURNING id
            `;
            const newReportId = Number(insertedReport[0].id);

            const staffUsers = await sql<{ id: number }[]>`
                SELECT id FROM kzhip.users WHERE role IN ('admin', 'coauthor')
            `;
            for (const staff of staffUsers) {
                await sql`
                    INSERT INTO kzhip.user_notifications (
                        user_id, type, submission_id, report_id, actor_name, submission_title, is_official, message, created_at
                    ) VALUES (
                        ${staff.id}, 'report_new', ${targetSubmissionId}, ${newReportId},
                        ${user.nickname}, ${notifTitle}, false, ${reason.slice(0, 300)}, NOW()
                    )
                `;
            }

            return json({
                message: 'Жалоба отправлена.',
            });
        }

        // 10.1 GET /my-reports
        if (method === 'GET' && route === '/my-reports') {
            const user = await getAuthUser(req);
            if (!user) return errorResponse('Требуется авторизация.', 401);

            const [complaintsRows, rows] = await Promise.all([
                sql<{
                    id: number;
                    status: string;
                    title: string;
                    content: string;
                    is_anonymous: boolean;
                    created_at: Date | string | null;
                    category_name: string | null;
                    comments_count: string;
                    latest_official_reply: string | null;
                }[]>`
                    SELECT
                        s.id,
                        s.status,
                        s.title,
                        s.content,
                        s.is_anonymous,
                        s.created_at,
                        c.name AS category_name,
                        (SELECT COUNT(*) FROM kzhip.comments cm WHERE cm.submission_id = s.id AND cm.deleted_at IS NULL)::text AS comments_count,
                        (
                            SELECT cm.content
                            FROM kzhip.comments cm
                            WHERE cm.submission_id = s.id
                              AND cm.is_official = true
                              AND cm.deleted_at IS NULL
                            ORDER BY cm.created_at DESC
                            LIMIT 1
                        ) AS latest_official_reply
                    FROM kzhip.submissions s
                    LEFT JOIN kzhip.categories c ON c.id = s.category_id
                    WHERE s.author_id = ${user.id}
                      AND s.type = 'complaint'
                    ORDER BY s.created_at DESC
                `,
                sql<{
                    id: number;
                    reportable_type: 'submission' | 'comment';
                    reportable_id: number;
                    reason: string;
                    status: 'open' | 'reviewed' | 'dismissed';
                    admin_reply: string | null;
                    replied_at: Date | string | null;
                    replied_by_nickname: string | null;
                    reviewer_nickname: string | null;
                    created_at: Date | string | null;
                    sub_id: number | null;
                    sub_title: string | null;
                    com_sub_id: number | null;
                    com_content: string | null;
                    com_deleted_at: Date | string | null;
                }[]>`
                    SELECT
                        r.id, r.reportable_type, r.reportable_id, r.reason, r.status,
                        r.admin_reply, r.replied_at, r.created_at,
                        rep2.nickname AS replied_by_nickname,
                        rev.nickname AS reviewer_nickname,
                        s.id AS sub_id, s.title AS sub_title,
                        c.submission_id AS com_sub_id, c.content AS com_content, c.deleted_at AS com_deleted_at
                    FROM kzhip.content_reports r
                    LEFT JOIN kzhip.users rev ON rev.id = r.reviewed_by
                    LEFT JOIN kzhip.users rep2 ON rep2.id = r.replied_by
                    LEFT JOIN kzhip.submissions s ON r.reportable_type = 'submission' AND s.id = r.reportable_id
                    LEFT JOIN kzhip.comments c ON r.reportable_type = 'comment' AND c.id = r.reportable_id
                    WHERE r.reporter_id = ${user.id}
                    ORDER BY r.created_at DESC
                `,
            ]);

            return json({
                complaints: complaintsRows.map((s) => ({
                    id: Number(s.id),
                    status: s.status,
                    status_label: STATUS_LABELS[s.status] ?? s.status,
                    title: s.title,
                    content: s.content,
                    category_name: s.category_name ?? 'Прочее',
                    is_anonymous: Boolean(s.is_anonymous),
                    comments_count: Number(s.comments_count ?? 0),
                    latest_official_reply: s.latest_official_reply ?? null,
                    created_at_formatted: formatFullDateTime(s.created_at),
                })),
                reports: rows.map((r) => {
                    let submissionId: number | null = null;
                    let targetPreview = '';
                    if (r.reportable_type === 'submission') {
                        submissionId = r.sub_id !== null ? Number(r.sub_id) : null;
                        targetPreview = r.sub_id !== null
                            ? `Обращение №${Number(r.sub_id)}: ${r.sub_title ?? ''}`
                            : 'Обращение удалено';
                    } else {
                        submissionId = r.com_sub_id !== null ? Number(r.com_sub_id) : null;
                        if (r.com_sub_id !== null) {
                            targetPreview = r.com_deleted_at !== null
                                ? 'Комментарий удалён'
                                : (r.com_content ?? '').slice(0, 120) + ((r.com_content ?? '').length > 120 ? '...' : '');
                        } else {
                            targetPreview = 'Комментарий не найден';
                        }
                    }

                    return {
                        id: Number(r.id),
                        reportable_type: r.reportable_type,
                        reportable_id: Number(r.reportable_id),
                        submission_id: submissionId,
                        target_preview: targetPreview,
                        reason: r.reason,
                        status: r.status,
                        reviewer_nickname: r.reviewer_nickname,
                        admin_reply: r.admin_reply,
                        replied_by_nickname: r.replied_by_nickname,
                        replied_at_formatted: r.replied_at ? formatFullDateTime(r.replied_at) : null,
                        created_at_formatted: formatFullDateTime(r.created_at),
                    };
                }),
            });
        }

        // 11. Admin endpoints
        if (method === 'GET' && route === '/admin') {
            const actor = await getAuthUser(req);
            if (!actor) return errorResponse('Требуется авторизация.', 401);
            if (!isModerator(actor)) return errorResponse('Доступ запрещён.', 403);

            const [submissionsRows, reportsRows, logsRows, categoriesRows, usersRows] = await Promise.all([
                sql<{
                    id: number;
                    type: string;
                    status: string;
                    title: string;
                    category_name: string | null;
                    is_anonymous: boolean;
                    author_nickname: string | null;
                    discussion_open: boolean;
                    comments_count: string;
                    created_at: Date | string | null;
                }[]>`
                    SELECT
                        s.id, s.type, s.status, s.title, s.is_anonymous, s.discussion_open, s.created_at,
                        c.name AS category_name,
                        u.nickname AS author_nickname,
                        (SELECT COUNT(*) FROM kzhip.comments cm WHERE cm.submission_id = s.id)::text AS comments_count
                    FROM kzhip.submissions s
                    LEFT JOIN kzhip.categories c ON c.id = s.category_id
                    LEFT JOIN kzhip.users u ON u.id = s.author_id
                    ORDER BY s.created_at DESC
                `,
                sql<{
                    id: number;
                    reportable_type: 'submission' | 'comment';
                    reportable_id: number;
                    reason: string;
                    status: 'open' | 'reviewed' | 'dismissed';
                    seen_at: Date | string | null;
                    admin_reply: string | null;
                    replied_at: Date | string | null;
                    replied_by_nickname: string | null;
                    reporter_nickname: string | null;
                    reviewer_nickname: string | null;
                    created_at: Date | string | null;
                    sub_id: number | null;
                    sub_title: string | null;
                    com_sub_id: number | null;
                    com_content: string | null;
                    com_deleted_at: Date | string | null;
                }[]>`
                    SELECT
                        r.id, r.reportable_type, r.reportable_id, r.reason, r.status,
                        r.seen_at, r.admin_reply, r.replied_at, r.created_at,
                        rep.nickname AS reporter_nickname,
                        rev.nickname AS reviewer_nickname,
                        rep2.nickname AS replied_by_nickname,
                        s.id AS sub_id, s.title AS sub_title,
                        c.submission_id AS com_sub_id, c.content AS com_content, c.deleted_at AS com_deleted_at
                    FROM kzhip.content_reports r
                    LEFT JOIN kzhip.users rep ON rep.id = r.reporter_id
                    LEFT JOIN kzhip.users rev ON rev.id = r.reviewed_by
                    LEFT JOIN kzhip.users rep2 ON rep2.id = r.replied_by
                    LEFT JOIN kzhip.submissions s ON r.reportable_type = 'submission' AND s.id = r.reportable_id
                    LEFT JOIN kzhip.comments c ON r.reportable_type = 'comment' AND c.id = r.reportable_id
                    ORDER BY r.created_at DESC
                `,
                sql<{
                    id: number;
                    action: string;
                    target_type: string;
                    target_id: number;
                    reason: string | null;
                    metadata: unknown;
                    actor_nickname: string | null;
                    created_at: Date | string | null;
                }[]>`
                    SELECT l.id, l.action, l.target_type, l.target_id, l.reason, l.metadata, l.created_at,
                           u.nickname AS actor_nickname
                    FROM kzhip.moderation_logs l
                    LEFT JOIN kzhip.users u ON u.id = l.actor_id
                    ORDER BY l.created_at DESC
                    LIMIT 80
                `,
                isAdmin(actor)
                    ? sql<{
                        id: number;
                        name: string;
                        slug: string;
                        description: string | null;
                        sort_order: number;
                        is_active: boolean;
                        submissions_count: string;
                    }[]>`
                        SELECT c.id, c.name, c.slug, c.description, c.sort_order, c.is_active,
                               COUNT(s.id)::text AS submissions_count
                        FROM kzhip.categories c
                        LEFT JOIN kzhip.submissions s ON s.category_id = c.id
                        GROUP BY c.id
                        ORDER BY c.sort_order ASC, c.id ASC
                    `
                    : Promise.resolve([]),
                isAdmin(actor)
                    ? sql<{
                        id: number;
                        nickname: string;
                        character_id: string;
                        role: 'user' | 'coauthor' | 'admin';
                        can_create_submissions: boolean;
                        can_comment: boolean;
                        muted_until: Date | string | null;
                        mute_reason: string | null;
                        created_at: Date | string | null;
                        submissions_count: string;
                        comments_count: string;
                    }[]>`
                        SELECT u.id, u.nickname, u.character_id, u.role, u.can_create_submissions,
                               u.can_comment, u.muted_until, u.mute_reason, u.created_at,
                               (SELECT COUNT(*) FROM kzhip.submissions s WHERE s.author_id = u.id)::text AS submissions_count,
                               (SELECT COUNT(*) FROM kzhip.comments c WHERE c.author_id = u.id)::text AS comments_count
                        FROM kzhip.users u
                        ORDER BY u.id ASC
                    `
                    : Promise.resolve([]),
            ]);

            return json({
                submissions: submissionsRows.map((s) => ({
                    id: Number(s.id),
                    type: s.type,
                    type_label: TYPE_LABELS[s.type] ?? s.type,
                    status: s.status,
                    status_label: STATUS_LABELS[s.status] ?? s.status,
                    title: s.title,
                    category_name: s.category_name ?? 'Прочее',
                    author_display: s.is_anonymous ? 'Анонимно' : (s.author_nickname ?? 'Удалённый аккаунт'),
                    discussion_open: Boolean(s.discussion_open),
                    comments_count: Number(s.comments_count ?? 0),
                    created_at_formatted: formatFullDateTime(s.created_at),
                })),
                reports: reportsRows.map((r) => {
                    let submissionId: number | null = null;
                    let targetPreview = '';
                    if (r.reportable_type === 'submission') {
                        submissionId = r.sub_id !== null ? Number(r.sub_id) : null;
                        targetPreview = r.sub_id !== null
                            ? `Обращение №${Number(r.sub_id)}: ${r.sub_title ?? ''}`
                            : 'Обращение удалено';
                    } else {
                        submissionId = r.com_sub_id !== null ? Number(r.com_sub_id) : null;
                        if (r.com_sub_id !== null) {
                            targetPreview = r.com_deleted_at !== null
                                ? 'Комментарий уже удалён'
                                : (r.com_content ?? '').slice(0, 120) + ((r.com_content ?? '').length > 120 ? '...' : '');
                        } else {
                            targetPreview = 'Комментарий не найден';
                        }
                    }

                    return {
                        id: Number(r.id),
                        reportable_type: r.reportable_type,
                        reportable_id: Number(r.reportable_id),
                        submission_id: submissionId,
                        target_preview: targetPreview,
                        reporter_nickname: r.reporter_nickname ?? 'Удалённый аккаунт',
                        reason: r.reason,
                        status: r.status,
                        is_new: r.seen_at === null,
                        reviewer_nickname: r.reviewer_nickname,
                        admin_reply: r.admin_reply,
                        replied_by_nickname: r.replied_by_nickname,
                        replied_at_formatted: r.replied_at ? formatFullDateTime(r.replied_at) : null,
                        created_at_formatted: formatFullDateTime(r.created_at),
                    };
                }),
                logs: logsRows.map(serializeLog),
                categories: categoriesRows.map((c) => ({
                    id: Number(c.id),
                    name: c.name,
                    slug: c.slug,
                    description: c.description,
                    sort_order: Number(c.sort_order),
                    is_active: Boolean(c.is_active),
                    submissions_count: Number(c.submissions_count ?? 0),
                })),
                users: usersRows.map((u) => {
                    const mutedUntil = u.muted_until ? new Date(u.muted_until) : null;
                    const userMuted = Boolean(mutedUntil && !Number.isNaN(mutedUntil.getTime()) && mutedUntil.getTime() > Date.now());
                    return {
                        id: Number(u.id),
                        nickname: u.nickname,
                        character_id: u.character_id,
                        role: u.role,
                        can_create_submissions: Boolean(u.can_create_submissions),
                        can_comment: Boolean(u.can_comment),
                        is_muted: userMuted,
                        muted_until_formatted: u.muted_until ? formatFullDateTime(u.muted_until) : null,
                        mute_reason: u.mute_reason,
                        submissions_count: Number(u.submissions_count ?? 0),
                        comments_count: Number(u.comments_count ?? 0),
                        created_at_formatted: formatFullDate(u.created_at),
                    };
                }),
                statusOptions: STATUS_OPTIONS,
            });
        }

        // PATCH /admin/submissions/:id/status
        const adminSubStatusMatch = route.match(/^\/admin\/submissions\/(\d+)\/status$/);
        if (method === 'PATCH' && adminSubStatusMatch) {
            const actor = await getAuthUser(req);
            if (!actor) return errorResponse('Требуется авторизация.', 401);
            if (!isModerator(actor)) return errorResponse('Доступ запрещён.', 403);

            const submissionId = Number(adminSubStatusMatch[1]);
            const body = await parseBody(req);
            const newStatus = typeof body.status === 'string' ? body.status : '';
            const reason = typeof body.reason === 'string' ? (body.reason.trim() || null) : null;

            if (!(newStatus in STATUS_LABELS)) {
                return validationError({ status: ['Некорректный статус.'] });
            }
            if (reason && reason.length > 500) {
                return validationError({ reason: ['Причина не должна быть длиннее 500 символов.'] });
            }

            const rows = await sql<{ id: number; status: string }[]>`
                SELECT id, status FROM kzhip.submissions WHERE id = ${submissionId} LIMIT 1
            `;
            const submission = rows[0];
            if (!submission) return errorResponse('Обращение не найдено.', 404);
            const oldStatus = submission.status;

            const logRow = await sql.begin(async (tx) => {
                await tx`
                    UPDATE kzhip.submissions SET status = ${newStatus}, updated_at = NOW()
                    WHERE id = ${submissionId}
                `;
                await tx`
                    INSERT INTO kzhip.status_history (
                        submission_id, old_status, new_status, changed_by, reason, created_at
                    ) VALUES (
                        ${submissionId}, ${oldStatus}, ${newStatus}, ${actor.id}, ${reason}, NOW()
                    )
                `;
                const insertedLog = await tx<{
                    id: number;
                    action: string;
                    target_type: string;
                    target_id: number;
                    reason: string | null;
                    metadata: unknown;
                    created_at: Date | string | null;
                }[]>`
                    INSERT INTO kzhip.moderation_logs (
                        actor_id, action, target_type, target_id, reason, metadata, created_at
                    ) VALUES (
                        ${actor.id}, 'submission.status_changed', 'submission', ${submissionId}, ${reason},
                        ${tx.json({ old_status: oldStatus, new_status: newStatus })}, NOW()
                    )
                    RETURNING id, action, target_type, target_id, reason, metadata, created_at
                `;
                return insertedLog[0];
            });

            return json({
                message: 'Статус обращения обновлён.',
                status: newStatus,
                status_label: STATUS_LABELS[newStatus] ?? newStatus,
                log: serializeLog({ ...logRow, actor_nickname: actor.nickname }),
            });
        }

        // PATCH /admin/submissions/:id/discussion
        const adminSubDiscMatch = route.match(/^\/admin\/submissions\/(\d+)\/discussion$/);
        if (method === 'PATCH' && adminSubDiscMatch) {
            const actor = await getAuthUser(req);
            if (!actor) return errorResponse('Требуется авторизация.', 401);
            if (!isModerator(actor)) return errorResponse('Доступ запрещён.', 403);

            const submissionId = Number(adminSubDiscMatch[1]);
            const rows = await sql<{ id: number; discussion_open: boolean }[]>`
                SELECT id, discussion_open FROM kzhip.submissions WHERE id = ${submissionId} LIMIT 1
            `;
            if (!rows[0]) return errorResponse('Обращение не найдено.', 404);
            const nextOpen = !Boolean(rows[0].discussion_open);
            const action = nextOpen ? 'submission.discussion_opened' : 'submission.discussion_closed';

            const logRow = await sql.begin(async (tx) => {
                await tx`
                    UPDATE kzhip.submissions SET discussion_open = ${nextOpen}, updated_at = NOW()
                    WHERE id = ${submissionId}
                `;
                const insertedLog = await tx<{
                    id: number;
                    action: string;
                    target_type: string;
                    target_id: number;
                    reason: string | null;
                    metadata: unknown;
                    created_at: Date | string | null;
                }[]>`
                    INSERT INTO kzhip.moderation_logs (
                        actor_id, action, target_type, target_id, created_at
                    ) VALUES (
                        ${actor.id}, ${action}, 'submission', ${submissionId}, NOW()
                    )
                    RETURNING id, action, target_type, target_id, reason, metadata, created_at
                `;
                return insertedLog[0];
            });

            return json({
                message: nextOpen ? 'Обсуждение открыто.' : 'Обсуждение закрыто.',
                discussion_open: nextOpen,
                log: serializeLog({ ...logRow, actor_nickname: actor.nickname }),
            });
        }

        // POST /admin/reports/mark-seen
        if (method === 'POST' && route === '/admin/reports/mark-seen') {
            const actor = await getAuthUser(req);
            if (!actor) return errorResponse('Требуется авторизация.', 401);
            if (!isModerator(actor)) return errorResponse('Доступ запрещён.', 403);

            await sql`
                UPDATE kzhip.content_reports
                SET seen_at = NOW()
                WHERE seen_at IS NULL
            `;
            return json({ ok: true });
        }

        // POST /admin/reports/:id/reply
        const adminReportReplyMatch = route.match(/^\/admin\/reports\/(\d+)\/reply$/);
        if (method === 'POST' && adminReportReplyMatch) {
            const actor = await getAuthUser(req);
            if (!actor) return errorResponse('Требуется авторизация.', 401);
            if (!isModerator(actor)) return errorResponse('Доступ запрещён.', 403);

            const reportId = Number(adminReportReplyMatch[1]);
            const body = await parseBody(req);
            const reply = typeof body.reply === 'string' ? body.reply.trim() : '';
            const nextStatus = typeof body.status === 'string' && (body.status === 'reviewed' || body.status === 'dismissed')
                ? body.status
                : null;

            if (!reply) {
                return validationError({ reply: ['Введите текст ответа на жалобу.'] });
            }
            if (reply.length < 2) {
                return validationError({ reply: ['Ответ должен содержать минимум 2 символа.'] });
            }
            if (reply.length > 2000) {
                return validationError({ reply: ['Ответ не должен быть длиннее 2000 символов.'] });
            }

            const existingRows = await sql<{
                id: number;
                reporter_id: number | null;
                reportable_type: 'submission' | 'comment';
                reportable_id: number;
                status: 'open' | 'reviewed' | 'dismissed';
                reviewer_nickname: string | null;
            }[]>`
                SELECT r.id, r.reporter_id, r.reportable_type, r.reportable_id, r.status, rev.nickname AS reviewer_nickname
                FROM kzhip.content_reports r
                LEFT JOIN kzhip.users rev ON rev.id = r.reviewed_by
                WHERE r.id = ${reportId}
                LIMIT 1
            `;
            const existing = existingRows[0];
            if (!existing) return errorResponse('Жалоба не найдена.', 404);

            let targetSubmissionId: number | null = null;
            let notifTitle = `Жалоба #${reportId}`;
            if (existing.reportable_type === 'submission') {
                const subRows = await sql<{ id: number; title: string }[]>`
                    SELECT id, title FROM kzhip.submissions WHERE id = ${existing.reportable_id} LIMIT 1
                `;
                if (subRows[0]) {
                    targetSubmissionId = Number(subRows[0].id);
                    notifTitle = `Обращение №${targetSubmissionId}: ${subRows[0].title}`.slice(0, 180);
                }
            } else {
                const comRows = await sql<{ submission_id: number; content: string }[]>`
                    SELECT submission_id, content FROM kzhip.comments WHERE id = ${existing.reportable_id} LIMIT 1
                `;
                if (comRows[0]) {
                    targetSubmissionId = Number(comRows[0].submission_id);
                    notifTitle = `Комментарий: ${comRows[0].content.replace(/\s+/g, ' ').trim()}`.slice(0, 180);
                }
            }

            const logRow = await sql.begin(async (tx) => {
                if (nextStatus) {
                    await tx`
                        UPDATE kzhip.content_reports
                        SET admin_reply = ${reply},
                            replied_by = ${actor.id},
                            replied_at = NOW(),
                            seen_at = COALESCE(seen_at, NOW()),
                            status = ${nextStatus},
                            reviewed_by = ${actor.id},
                            reviewed_at = NOW(),
                            updated_at = NOW()
                        WHERE id = ${reportId}
                    `;
                } else {
                    await tx`
                        UPDATE kzhip.content_reports
                        SET admin_reply = ${reply},
                            replied_by = ${actor.id},
                            replied_at = NOW(),
                            seen_at = COALESCE(seen_at, NOW()),
                            updated_at = NOW()
                        WHERE id = ${reportId}
                    `;
                }

                const insertedLog = await tx<{
                    id: number;
                    action: string;
                    target_type: string;
                    target_id: number;
                    reason: string | null;
                    metadata: unknown;
                    created_at: Date | string | null;
                }[]>`
                    INSERT INTO kzhip.moderation_logs (
                        actor_id, action, target_type, target_id, reason, created_at
                    ) VALUES (
                        ${actor.id}, 'report.replied', 'report', ${reportId}, ${reply.slice(0, 500)}, NOW()
                    )
                    RETURNING id, action, target_type, target_id, reason, metadata, created_at
                `;
                return insertedLog[0];
            });

            if (existing.reporter_id !== null && Number(existing.reporter_id) !== Number(actor.id)) {
                await sql`
                    INSERT INTO kzhip.user_notifications (
                        user_id, type, submission_id, report_id, actor_name, submission_title, is_official, message, created_at
                    ) VALUES (
                        ${existing.reporter_id}, 'report_reply', ${targetSubmissionId}, ${reportId},
                        ${actor.nickname}, ${notifTitle}, true, ${reply.slice(0, 300)}, NOW()
                    )
                `;
            }

            return json({
                message: 'Ответ на жалобу отправлен.',
                admin_reply: reply,
                replied_by_nickname: actor.nickname,
                replied_at_formatted: formatFullDateTime(new Date()),
                status: nextStatus ?? existing.status,
                reviewer_nickname: nextStatus ? actor.nickname : existing.reviewer_nickname,
                log: serializeLog({ ...logRow, actor_nickname: actor.nickname }),
            });
        }

        // PATCH /admin/reports/:id
        const adminReportMatch = route.match(/^\/admin\/reports\/(\d+)$/);
        if (method === 'PATCH' && adminReportMatch) {
            const actor = await getAuthUser(req);
            if (!actor) return errorResponse('Требуется авторизация.', 401);
            if (!isModerator(actor)) return errorResponse('Доступ запрещён.', 403);

            const reportId = Number(adminReportMatch[1]);
            const body = await parseBody(req);
            const status = typeof body.status === 'string' ? body.status : '';
            const reply = typeof body.reply === 'string' ? body.reply.trim() : '';

            if (status !== 'reviewed' && status !== 'dismissed') {
                return validationError({ status: ['Некорректный статус жалобы.'] });
            }
            if (reply.length > 2000) {
                return validationError({ reply: ['Ответ не должен быть длиннее 2000 символов.'] });
            }

            const existingRows = await sql<{
                id: number;
                reporter_id: number | null;
                reportable_type: 'submission' | 'comment';
                reportable_id: number;
                admin_reply: string | null;
                replied_at: Date | string | null;
            }[]>`
                SELECT id, reporter_id, reportable_type, reportable_id, admin_reply, replied_at
                FROM kzhip.content_reports WHERE id = ${reportId} LIMIT 1
            `;
            const existing = existingRows[0];
            if (!existing) return errorResponse('Жалоба не найдена.', 404);

            const logRow = await sql.begin(async (tx) => {
                if (reply) {
                    await tx`
                        UPDATE kzhip.content_reports
                        SET status = ${status},
                            reviewed_by = ${actor.id},
                            reviewed_at = NOW(),
                            seen_at = COALESCE(seen_at, NOW()),
                            admin_reply = ${reply},
                            replied_by = ${actor.id},
                            replied_at = NOW(),
                            updated_at = NOW()
                        WHERE id = ${reportId}
                    `;
                } else {
                    await tx`
                        UPDATE kzhip.content_reports
                        SET status = ${status},
                            reviewed_by = ${actor.id},
                            reviewed_at = NOW(),
                            seen_at = COALESCE(seen_at, NOW()),
                            updated_at = NOW()
                        WHERE id = ${reportId}
                    `;
                }
                const insertedLog = await tx<{
                    id: number;
                    action: string;
                    target_type: string;
                    target_id: number;
                    reason: string | null;
                    metadata: unknown;
                    created_at: Date | string | null;
                }[]>`
                    INSERT INTO kzhip.moderation_logs (
                        actor_id, action, target_type, target_id, reason, created_at
                    ) VALUES (
                        ${actor.id}, ${`report.${status}`}, 'report', ${reportId}, ${reply ? reply.slice(0, 500) : null}, NOW()
                    )
                    RETURNING id, action, target_type, target_id, reason, metadata, created_at
                `;
                return insertedLog[0];
            });

            if (reply && existing.reporter_id !== null && Number(existing.reporter_id) !== Number(actor.id)) {
                await sql`
                    INSERT INTO kzhip.user_notifications (
                        user_id, type, submission_id, report_id, actor_name, submission_title, is_official, message, created_at
                    ) VALUES (
                        ${existing.reporter_id}, 'report_reply', NULL, ${reportId},
                        ${actor.nickname}, ${`Жалоба #${reportId}`}, true, ${reply.slice(0, 300)}, NOW()
                    )
                `;
            }

            return json({
                message: 'Статус жалобы обновлён.',
                status,
                reviewer_nickname: actor.nickname,
                admin_reply: reply || existing.admin_reply,
                replied_by_nickname: reply ? actor.nickname : null,
                replied_at_formatted: reply ? formatFullDateTime(new Date()) : (existing.replied_at ? formatFullDateTime(existing.replied_at) : null),
                log: serializeLog({ ...logRow, actor_nickname: actor.nickname }),
            });
        }

        // POST /admin/categories
        if (method === 'POST' && route === '/admin/categories') {
            const actor = await getAuthUser(req);
            if (!actor) return errorResponse('Требуется авторизация.', 401);
            if (!isAdmin(actor)) return errorResponse('Доступ запрещён.', 403);

            const body = await parseBody(req);
            const name = typeof body.name === 'string' ? body.name.trim() : '';
            const description = typeof body.description === 'string' ? (body.description.trim() || null) : null;
            const sortOrder = body.sort_order !== undefined && body.sort_order !== null ? Number(body.sort_order) : 0;

            if (!name) return validationError({ name: ['Укажите название сферы.'] });
            if (name.length > 80) return validationError({ name: ['Название не должно быть длиннее 80 символов.'] });
            if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 999) {
                return validationError({ sort_order: ['Некорректный порядок сортировки.'] });
            }

            const baseSlug = slugifyRu(name);
            let slug = baseSlug;
            let suffix = 2;
            while (true) {
                const dup = await sql<{ id: number }[]>`
                    SELECT id FROM kzhip.categories WHERE slug = ${slug} LIMIT 1
                `;
                if (dup.length === 0) break;
                slug = `${baseSlug}-${suffix}`;
                suffix++;
            }

            const [category, logRow] = await sql.begin(async (tx) => {
                const insertedCat = await tx<{
                    id: number;
                    name: string;
                    slug: string;
                    description: string | null;
                    sort_order: number;
                    is_active: boolean;
                }[]>`
                    INSERT INTO kzhip.categories (name, slug, description, sort_order, is_active, created_at, updated_at)
                    VALUES (${name}, ${slug}, ${description}, ${sortOrder}, true, NOW(), NOW())
                    RETURNING id, name, slug, description, sort_order, is_active
                `;
                const cat = insertedCat[0];
                const insertedLog = await tx<{
                    id: number;
                    action: string;
                    target_type: string;
                    target_id: number;
                    reason: string | null;
                    metadata: unknown;
                    created_at: Date | string | null;
                }[]>`
                    INSERT INTO kzhip.moderation_logs (
                        actor_id, action, target_type, target_id, metadata, created_at
                    ) VALUES (
                        ${actor.id}, 'category.created', 'category', ${cat.id}, ${tx.json({ name: cat.name })}, NOW()
                    )
                    RETURNING id, action, target_type, target_id, reason, metadata, created_at
                `;
                return [cat, insertedLog[0]];
            });

            return json(
                {
                    message: 'Сфера создана.',
                    category: {
                        id: Number(category.id),
                        name: category.name,
                        slug: category.slug,
                        description: category.description,
                        sort_order: Number(category.sort_order),
                        is_active: Boolean(category.is_active),
                        submissions_count: 0,
                    },
                    log: serializeLog({ ...logRow, actor_nickname: actor.nickname }),
                },
                201,
            );
        }

        // PATCH /admin/categories/:id
        const adminCatMatch = route.match(/^\/admin\/categories\/(\d+)$/);
        if (method === 'PATCH' && adminCatMatch) {
            const actor = await getAuthUser(req);
            if (!actor) return errorResponse('Требуется авторизация.', 401);
            if (!isAdmin(actor)) return errorResponse('Доступ запрещён.', 403);

            const categoryId = Number(adminCatMatch[1]);
            const body = await parseBody(req);
            const name = typeof body.name === 'string' ? body.name.trim() : '';
            const description = typeof body.description === 'string' ? (body.description.trim() || null) : null;
            const sortOrder = Number(body.sort_order ?? 0);
            const isActive = Boolean(body.is_active);

            if (!name || name.length > 80) {
                return validationError({ name: ['Укажите корректное название сферы (1–80 символов).'] });
            }

            const existing = await sql<{ id: number }[]>`SELECT id FROM kzhip.categories WHERE id = ${categoryId} LIMIT 1`;
            if (!existing[0]) return errorResponse('Сфера не найдена.', 404);

            const [category, logRow] = await sql.begin(async (tx) => {
                const upd = await tx<{
                    id: number;
                    name: string;
                    slug: string;
                    description: string | null;
                    sort_order: number;
                    is_active: boolean;
                }[]>`
                    UPDATE kzhip.categories
                    SET name = ${name}, description = ${description}, sort_order = ${sortOrder}, is_active = ${isActive}, updated_at = NOW()
                    WHERE id = ${categoryId}
                    RETURNING id, name, slug, description, sort_order, is_active
                `;
                const cat = upd[0];
                const insertedLog = await tx<{
                    id: number;
                    action: string;
                    target_type: string;
                    target_id: number;
                    reason: string | null;
                    metadata: unknown;
                    created_at: Date | string | null;
                }[]>`
                    INSERT INTO kzhip.moderation_logs (
                        actor_id, action, target_type, target_id, metadata, created_at
                    ) VALUES (
                        ${actor.id}, 'category.updated', 'category', ${cat.id},
                        ${tx.json({ name: cat.name, is_active: Boolean(cat.is_active) })}, NOW()
                    )
                    RETURNING id, action, target_type, target_id, reason, metadata, created_at
                `;
                return [cat, insertedLog[0]];
            });

            return json({
                message: 'Сфера обновлена.',
                category: {
                    id: Number(category.id),
                    name: category.name,
                    slug: category.slug,
                    description: category.description,
                    sort_order: Number(category.sort_order),
                    is_active: Boolean(category.is_active),
                },
                log: serializeLog({ ...logRow, actor_nickname: actor.nickname }),
            });
        }

        // PATCH /admin/users/:id
        const adminUserMatch = route.match(/^\/admin\/users\/(\d+)$/);
        if (method === 'PATCH' && adminUserMatch) {
            const actor = await getAuthUser(req);
            if (!actor) return errorResponse('Требуется авторизация.', 401);
            if (!isAdmin(actor)) return errorResponse('Доступ запрещён.', 403);

            const targetId = Number(adminUserMatch[1]);
            const rows = await sql<DbUser[]>`SELECT * FROM kzhip.users WHERE id = ${targetId} LIMIT 1`;
            const target = rows[0];
            if (!target) return errorResponse('Пользователь не найден.', 404);

            const body = await parseBody(req);
            const newNickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';
            const newRole = typeof body.role === 'string' ? body.role : '';

            if (!newNickname) return validationError({ nickname: ['Укажите имя пользователя.'] });
            if (newNickname.length < 2) return validationError({ nickname: ['Имя должно содержать минимум 2 символа.'] });
            if (newNickname.length > 32) return validationError({ nickname: ['Имя не должно быть длиннее 32 символов.'] });
            if (!['user', 'coauthor', 'admin'].includes(newRole)) {
                return validationError({ role: ['Некорректная роль.'] });
            }

            const dup = await sql<{ id: number }[]>`
                SELECT id FROM kzhip.users WHERE LOWER(nickname) = ${newNickname.toLowerCase()} AND id != ${targetId} LIMIT 1
            `;
            if (dup.length > 0) {
                return validationError({ nickname: ['Это имя уже занято другим пользователем.'] });
            }

            if (Number(target.id) === Number(actor.id) && newRole !== 'admin') {
                return validationError({ role: ['Нельзя снять роль администратора с самого себя.'] });
            }

            const oldRole = target.role;
            const oldNickname = target.nickname;

            const logRow = await sql.begin(async (tx) => {
                await tx`
                    UPDATE kzhip.users SET nickname = ${newNickname}, role = ${newRole}, updated_at = NOW()
                    WHERE id = ${targetId}
                `;
                const insertedLog = await tx<{
                    id: number;
                    action: string;
                    target_type: string;
                    target_id: number;
                    reason: string | null;
                    metadata: unknown;
                    created_at: Date | string | null;
                }[]>`
                    INSERT INTO kzhip.moderation_logs (
                        actor_id, action, target_type, target_id, metadata, created_at
                    ) VALUES (
                        ${actor.id}, 'user.updated', 'user', ${targetId},
                        ${tx.json({ old_nickname: oldNickname, new_nickname: newNickname, old_role: oldRole, new_role: newRole })},
                        NOW()
                    )
                    RETURNING id, action, target_type, target_id, reason, metadata, created_at
                `;
                return insertedLog[0];
            });

            return json({
                message: 'Данные пользователя обновлены.',
                user: { id: targetId, nickname: newNickname, role: newRole },
                log: serializeLog({ ...logRow, actor_nickname: actor.nickname }),
            });
        }

        // PATCH /admin/users/:id/restrictions
        const adminRestrictMatch = route.match(/^\/admin\/users\/(\d+)\/restrictions$/);
        if (method === 'PATCH' && adminRestrictMatch) {
            const actor = await getAuthUser(req);
            if (!actor) return errorResponse('Требуется авторизация.', 401);
            if (!isAdmin(actor)) return errorResponse('Доступ запрещён.', 403);

            const targetId = Number(adminRestrictMatch[1]);
            const rows = await sql<DbUser[]>`SELECT * FROM kzhip.users WHERE id = ${targetId} LIMIT 1`;
            const target = rows[0];
            if (!target) return errorResponse('Пользователь не найден.', 404);

            if (Number(target.id) === Number(actor.id)) {
                return validationError({ mute_reason: ['Нельзя наложить ограничения на самого себя.'] });
            }

            const body = await parseBody(req);
            const canCreate = Boolean(body.can_create_submissions);
            const canComm = Boolean(body.can_comment);
            const muteHours = body.mute_hours ? Math.min(8760, Math.max(0, Number(body.mute_hours))) : 0;
            const rawReason = typeof body.mute_reason === 'string' ? (body.mute_reason.trim() || null) : null;
            const mutedUntil = muteHours > 0 ? new Date(Date.now() + muteHours * 3600 * 1000) : null;
            const muteReason = mutedUntil !== null || !canCreate || !canComm ? rawReason : null;

            const logRow = await sql.begin(async (tx) => {
                await tx`
                    UPDATE kzhip.users
                    SET can_create_submissions = ${canCreate},
                        can_comment = ${canComm},
                        muted_until = ${mutedUntil ? mutedUntil.toISOString() : null},
                        mute_reason = ${muteReason},
                        updated_at = NOW()
                    WHERE id = ${targetId}
                `;
                const insertedLog = await tx<{
                    id: number;
                    action: string;
                    target_type: string;
                    target_id: number;
                    reason: string | null;
                    metadata: unknown;
                    created_at: Date | string | null;
                }[]>`
                    INSERT INTO kzhip.moderation_logs (
                        actor_id, action, target_type, target_id, reason, metadata, created_at
                    ) VALUES (
                        ${actor.id}, 'user.restrictions_updated', 'user', ${targetId}, ${muteReason},
                        ${tx.json({
                            nickname: target.nickname,
                            can_create_submissions: canCreate,
                            can_comment: canComm,
                            muted_until: mutedUntil ? mutedUntil.toISOString() : null,
                        })},
                        NOW()
                    )
                    RETURNING id, action, target_type, target_id, reason, metadata, created_at
                `;
                return insertedLog[0];
            });

            return json({
                message: 'Ограничения пользователя обновлены.',
                user: {
                    id: targetId,
                    can_create_submissions: canCreate,
                    can_comment: canComm,
                    is_muted: mutedUntil !== null && mutedUntil.getTime() > Date.now(),
                    muted_until_formatted: mutedUntil ? formatFullDateTime(mutedUntil) : null,
                    mute_reason: muteReason,
                },
                log: serializeLog({ ...logRow, actor_nickname: actor.nickname }),
            });
        }

        // POST /admin/users/:id/reset-password
        const adminResetPwMatch = route.match(/^\/admin\/users\/(\d+)\/reset-password$/);
        if (method === 'POST' && adminResetPwMatch) {
            const actor = await getAuthUser(req);
            if (!actor) return errorResponse('Требуется авторизация.', 401);
            if (!isAdmin(actor)) return errorResponse('Доступ запрещён.', 403);

            const targetId = Number(adminResetPwMatch[1]);
            const rows = await sql<DbUser[]>`SELECT * FROM kzhip.users WHERE id = ${targetId} LIMIT 1`;
            const target = rows[0];
            if (!target) return errorResponse('Пользователь не найден.', 404);

            const temporaryPassword = randomPassword(12);
            const hash = hashPassword(temporaryPassword);

            const logRow = await sql.begin(async (tx) => {
                await tx`
                    UPDATE kzhip.users SET password = ${hash}, updated_at = NOW() WHERE id = ${targetId}
                `;
                const insertedLog = await tx<{
                    id: number;
                    action: string;
                    target_type: string;
                    target_id: number;
                    reason: string | null;
                    metadata: unknown;
                    created_at: Date | string | null;
                }[]>`
                    INSERT INTO kzhip.moderation_logs (
                        actor_id, action, target_type, target_id, metadata, created_at
                    ) VALUES (
                        ${actor.id}, 'user.password_reset', 'user', ${targetId},
                        ${tx.json({ nickname: target.nickname })}, NOW()
                    )
                    RETURNING id, action, target_type, target_id, reason, metadata, created_at
                `;
                return insertedLog[0];
            });

            return json({
                message: 'Создан новый временный пароль. Передайте его пользователю.',
                temporary_password: temporaryPassword,
                log: serializeLog({ ...logRow, actor_nickname: actor.nickname }),
            });
        }

        // DELETE /admin/users/:id
        if (method === 'DELETE' && adminUserMatch) {
            const actor = await getAuthUser(req);
            if (!actor) return errorResponse('Требуется авторизация.', 401);
            if (!isAdmin(actor)) return errorResponse('Доступ запрещён.', 403);

            const targetId = Number(adminUserMatch[1]);
            const rows = await sql<DbUser[]>`SELECT * FROM kzhip.users WHERE id = ${targetId} LIMIT 1`;
            const target = rows[0];
            if (!target) return errorResponse('Пользователь не найден.', 404);

            if (Number(target.id) === Number(actor.id)) {
                return validationError({ user: ['Нельзя удалить собственный аккаунт из панели.'] });
            }

            const deletedNickname = target.nickname;

            const logRow = await sql.begin(async (tx) => {
                await tx`DELETE FROM kzhip.users WHERE id = ${targetId}`;
                const insertedLog = await tx<{
                    id: number;
                    action: string;
                    target_type: string;
                    target_id: number;
                    reason: string | null;
                    metadata: unknown;
                    created_at: Date | string | null;
                }[]>`
                    INSERT INTO kzhip.moderation_logs (
                        actor_id, action, target_type, target_id, metadata, created_at
                    ) VALUES (
                        ${actor.id}, 'user.deleted', 'user', ${targetId},
                        ${tx.json({ nickname: deletedNickname })}, NOW()
                    )
                    RETURNING id, action, target_type, target_id, reason, metadata, created_at
                `;
                return insertedLog[0];
            });

            return json({
                message: `Аккаунт ${deletedNickname} удалён.`,
                log: serializeLog({ ...logRow, actor_nickname: actor.nickname }),
            });
        }

        return errorResponse('Маршрут не найден.', 404);
    } catch (err) {
        console.error('kzhip-api error:', err);
        return errorResponse('Внутренняя ошибка сервера.', 500);
    }
});
