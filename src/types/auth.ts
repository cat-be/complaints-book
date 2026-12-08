export type UserRole = 'user' | 'coauthor' | 'admin';

export type User = {
    id: number;
    nickname: string;
    character_id: string;
    role: UserRole;
    avatar?: string;
    created_at: string;
    updated_at: string;
    [key: string]: unknown;
};

export type Auth = {
    user: User | null;
};
