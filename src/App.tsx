import { useEffect } from 'react';
import { Toaster } from '@/components/ui/sonner';
import { AuthProvider } from '@/lib/auth';
import { useLocation } from '@/lib/router';
import AdminIndex from '@/pages/admin/index';
import Login from '@/pages/auth/login';
import Register from '@/pages/auth/register';
import MyReportsPage from '@/pages/reports/index';
import Profile from '@/pages/settings/profile';
import Security from '@/pages/settings/security';
import SubmissionsIndex from '@/pages/submissions/index';

const TITLES: Record<string, string> = {
    '/': 'Книга жалоб и предложений',
    '/login': 'Вход — КЖиП',
    '/register': 'Регистрация — КЖиП',
    '/my-reports': 'Мои жалобы — КЖиП',
    '/admin': 'Панель управления — КЖиП',
    '/settings/profile': 'Профиль — КЖиП',
    '/settings/security': 'Безопасность — КЖиП',
};

function RouterView() {
    const { pathname } = useLocation();

    useEffect(() => {
        document.title = TITLES[pathname] ?? 'Книга жалоб и предложений';
    }, [pathname]);

    switch (pathname) {
        case '/login':
            return <Login />;
        case '/register':
            return <Register />;
        case '/my-reports':
            return <MyReportsPage />;
        case '/admin':
            return <AdminIndex />;
        case '/settings/profile':
            return <Profile />;
        case '/settings/security':
            return <Security />;
        default:
            return <SubmissionsIndex />;
    }
}

export default function App() {
    return (
        <AuthProvider>
            <RouterView />
            <Toaster />
        </AuthProvider>
    );
}
