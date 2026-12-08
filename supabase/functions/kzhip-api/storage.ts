import { createClient } from '@supabase/supabase-js';

export const EVIDENCE_BUCKET = 'kzhip-evidence';

let bucketEnsured = false;

export function getSupabaseAdmin() {
    const url = Deno.env.get('SUPABASE_URL');
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key) {
        throw new Error('SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing');
    }
    return createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
    });
}

export async function ensureEvidenceBucket(): Promise<void> {
    if (bucketEnsured) {
        return;
    }

    const admin = getSupabaseAdmin();
    const { data: existing } = await admin.storage.getBucket(EVIDENCE_BUCKET);
    if (!existing) {
        await admin.storage.createBucket(EVIDENCE_BUCKET, {
            public: false,
            fileSizeLimit: 10 * 1024 * 1024,
            allowedMimeTypes: [
                'image/jpeg',
                'image/png',
                'image/webp',
                'image/gif',
                'application/pdf',
            ],
        });
    }

    bucketEnsured = true;
}
