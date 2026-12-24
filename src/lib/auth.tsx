import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from 'react';
import { apiGet, apiJson, getSessionToken, setSessionToken } from '@/lib/api';
import type { User } from '@/types';
import type { NotificationsState } from '@/types/kzhip';

type AuthContextValue = {
    user: User | null;
    notifications: NotificationsState;
    ready: boolean;
    setUser: (user: User | null) => void;
    setNotifications: React.Dispatch<React.SetStateAction<NotificationsState>>;
    login: (payload: {
        nickname: string;
        password: string;
        remember: boolean;
    }) => Promise<void>;
    register: (payload: {
        nickname: string;
        character_id: string;
        password: string;
        password_confirmation: string;
    }) => Promise<void>;
    logout: () => void;
    refreshMe: () => Promise<void>;
};

const EMPTY_NOTIFICATIONS: NotificationsState = { unread_count: 0, items: [] };

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [notifications, setNotifications] =
        useState<NotificationsState>(EMPTY_NOTIFICATIONS);
    const [ready, setReady] = useState(false);

    const refreshMe = useCallback(async () => {
        if (!getSessionToken()) {
            setUser(null);
            setNotifications(EMPTY_NOTIFICATIONS);
            setReady(true);
            return;
        }
        try {
            const data = await apiGet<{
                user: User | null;
                notifications: NotificationsState;
            }>('/auth/me');
            setUser(data.user);
            setNotifications(data.notifications ?? EMPTY_NOTIFICATIONS);
            if (!data.user) {
                setSessionToken(null);
            }
        } catch {
            setUser(null);
            setNotifications(EMPTY_NOTIFICATIONS);
        } finally {
            setReady(true);
        }
    }, []);

    useEffect(() => {
        void refreshMe();

        const syncOnVisible = () => {
            if (
                document.visibilityState === 'visible' &&
                getSessionToken()
            ) {
                void refreshMe();
            }
        };

        const interval = window.setInterval(syncOnVisible, 10000);
        window.addEventListener('focus', syncOnVisible);
        document.addEventListener('visibilitychange', syncOnVisible);

        return () => {
            window.clearInterval(interval);
            window.removeEventListener('focus', syncOnVisible);
            document.removeEventListener('visibilitychange', syncOnVisible);
        };
    }, [refreshMe]);

    const login = useCallback(
        async (payload: {
            nickname: string;
            password: string;
            remember: boolean;
        }) => {
            const data = await apiJson<{
                token: string;
                user: User;
                notifications: NotificationsState;
            }>('/auth/login', 'POST', payload);
            setSessionToken(data.token, payload.remember);
            setUser(data.user);
            setNotifications(data.notifications ?? EMPTY_NOTIFICATIONS);
        },
        [],
    );

    const register = useCallback(
        async (payload: {
            nickname: string;
            character_id: string;
            password: string;
            password_confirmation: string;
        }) => {
            const data = await apiJson<{
                token: string;
                user: User;
                notifications: NotificationsState;
            }>('/auth/register', 'POST', payload);
            setSessionToken(data.token, true);
            setUser(data.user);
            setNotifications(data.notifications ?? EMPTY_NOTIFICATIONS);
        },
        [],
    );

    const logout = useCallback(() => {
        setSessionToken(null);
        setUser(null);
        setNotifications(EMPTY_NOTIFICATIONS);
    }, []);

    return (
        <AuthContext.Provider
            value={{
                user,
                notifications,
                ready,
                setUser,
                setNotifications,
                login,
                register,
                logout,
                refreshMe,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth(): AuthContextValue {
    const ctx = useContext(AuthContext);
    if (!ctx) {
        throw new Error('useAuth must be used inside AuthProvider');
    }
    return ctx;
}
