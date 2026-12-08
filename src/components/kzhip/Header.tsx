import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth';
import { Link } from '@/lib/router';
import type { User } from '@/types';
import type { NotificationItem, NotificationsState } from '@/types/kzhip';

type Props = {
    user: User | null;
    notifications?: NotificationsState;
    onOpenCreate: () => void;
    onSelectNotification?: (item: NotificationItem) => void;
    onMarkAllNotificationsRead?: () => void;
};

export function Header({
    user,
    notifications,
    onOpenCreate,
    onSelectNotification,
    onMarkAllNotificationsRead,
}: Props) {
    const { logout } = useAuth();
    const isModerator =
        user?.role === 'coauthor' || user?.role === 'admin';
    const [notifOpen, setNotifOpen] = useState(false);
    const notifRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!notifOpen) return;

        const handleOutside = (e: MouseEvent) => {
            if (
                notifRef.current &&
                !notifRef.current.contains(e.target as Node)
            ) {
                setNotifOpen(false);
            }
        };

        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, [notifOpen]);

    const unreadCount = notifications?.unread_count ?? 0;
    const notifItems = notifications?.items ?? [];

    return (
        <header className="mx-auto flex h-16 w-[min(100%-32px,1440px)] items-center justify-end border-b border-[#e2e0da] bg-[#f7f6f3] md:w-[min(100%-48px,1440px)]">
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                {user ? (
                    <>
                        <Link
                            href="/settings/profile"
                            className="text-[13px] font-medium text-[#20211f] transition-colors hover:text-[#555751]"
                            title="Настройки профиля"
                        >
                            {user.nickname}
                        </Link>

                        <div ref={notifRef} className="relative">
                            <button
                                type="button"
                                onClick={() => setNotifOpen((v) => !v)}
                                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#e2e0da] bg-white px-3 py-1.5 text-[13px] font-medium text-[#20211f] transition-colors hover:bg-[#f0efeb]"
                            >
                                <span>Уведомления</span>
                                {unreadCount > 0 && (
                                    <span className="rounded-[5px] bg-[#20211f] px-1.5 py-0.5 text-[11px] leading-none text-white">
                                        {unreadCount}
                                    </span>
                                )}
                            </button>

                            {notifOpen && (
                                <div className="absolute right-0 z-30 mt-2 w-80 max-w-[calc(100vw-32px)] rounded-[10px] border border-[#e2e0da] bg-white p-3 shadow-[0_12px_32px_#1718151a]">
                                    <div className="mb-2 flex items-center justify-between border-b border-[#efeee9] pb-2">
                                        <span className="text-[13px] font-semibold text-[#20211f]">
                                            Уведомления
                                        </span>
                                        {unreadCount > 0 &&
                                            onMarkAllNotificationsRead && (
                                                <button
                                                    type="button"
                                                    onClick={
                                                        onMarkAllNotificationsRead
                                                    }
                                                    className="cursor-pointer text-[11px] text-[#555751] underline underline-offset-2 hover:text-[#20211f]"
                                                >
                                                    Прочитать все
                                                </button>
                                            )}
                                    </div>

                                    {notifItems.length === 0 ? (
                                        <p className="py-4 text-center text-[12px] text-[#777972]">
                                            Уведомлений пока нет.
                                        </p>
                                    ) : (
                                        <div className="max-h-80 space-y-1.5 overflow-auto">
                                            {notifItems.map((item) => (
                                                <button
                                                    key={item.id}
                                                    type="button"
                                                    onClick={() => {
                                                        setNotifOpen(false);
                                                        onSelectNotification?.(
                                                            item,
                                                        );
                                                    }}
                                                    className={`block w-full cursor-pointer rounded-[7px] border p-2.5 text-left text-[12px] transition-colors ${
                                                        item.is_read
                                                            ? 'border-transparent bg-[#fcfcfb] text-[#555751] hover:bg-[#f0efeb]'
                                                            : 'border-[#e2e0da] bg-[#f7f6f3] text-[#20211f] hover:bg-[#f0efeb]'
                                                    }`}
                                                >
                                                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#777972]">
                                                        <span>
                                                            {item.is_official
                                                                ? 'Ответ верха'
                                                                : 'Комментарий'}
                                                        </span>
                                                        <span>
                                                            {
                                                                item.created_at_formatted
                                                            }
                                                        </span>
                                                    </div>
                                                    <div className="mt-0.5 leading-[17px]">
                                                        <b>{item.actor_name}</b>{' '}
                                                        в «
                                                        {item.submission_title}»
                                                    </div>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {isModerator && (
                            <Link
                                href="/admin"
                                className="inline-flex min-h-9 items-center rounded-[8px] border border-[#e2e0da] bg-white px-3 py-1.5 text-[13px] font-medium text-[#20211f] transition-colors hover:bg-[#f0efeb]"
                            >
                                Управление
                            </Link>
                        )}
                        <button
                            type="button"
                            onClick={() => {
                                logout();
                                toast.success('Вы вышли из аккаунта.');
                            }}
                            className="inline-flex min-h-9 cursor-pointer items-center rounded-[8px] border border-[#e2e0da] bg-white px-3 py-1.5 text-[13px] font-medium text-[#20211f] transition-colors hover:bg-[#f0efeb]"
                        >
                            Выйти
                        </button>
                    </>
                ) : (
                    <>
                        <Link
                            href="/login"
                            className="inline-flex min-h-9 items-center rounded-[8px] border border-[#e2e0da] bg-white px-3 py-1.5 text-[13px] font-medium text-[#20211f] transition-colors hover:bg-[#f0efeb]"
                        >
                            Войти
                        </Link>
                        <Link
                            href="/register"
                            className="inline-flex min-h-9 items-center rounded-[8px] border border-[#e2e0da] bg-white px-3 py-1.5 text-[13px] font-medium text-[#20211f] transition-colors hover:bg-[#f0efeb]"
                        >
                            Регистрация
                        </Link>
                    </>
                )}

                <button
                    type="button"
                    onClick={onOpenCreate}
                    className="inline-flex min-h-9 cursor-pointer items-center rounded-[8px] border border-[#20211f] bg-[#20211f] px-3.5 py-1.5 text-[13px] font-medium text-white transition-colors hover:border-[#3b3c39] hover:bg-[#3b3c39]"
                >
                    ＋ Написать
                </button>
            </div>
        </header>
    );
}
