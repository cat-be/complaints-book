import postgres from 'postgres';

const dbUrl = Deno.env.get('SUPABASE_DB_URL');

if (!dbUrl) {
    throw new Error('SUPABASE_DB_URL is not configured');
}

export const sql = postgres(dbUrl, {
    prepare: false,
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
});
