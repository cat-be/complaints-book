import { Bell, LogOut } from 'lucide-react';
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

function getNotificationBadgeLabel(item: NotificationItem): string {
    switch (item.type) {
        case 'report_new':
            return 'Новая жалоба';
        case 'report_reply':
            return 'Ответ на вашу жалобу';
        case 'comment_reply':
            return 'Ответ на ваш комментарий';
        default:
            return item.is_official ? 'Ответ верха' : 'Комментарий';
    }
}

export function Header({
    user,
    notifications,
    onOpenCreate,
    onSelectNotification,
    onMarkAllNotificationsRead,
}: Props) {
    const { logout, refreshMe } = useAuth();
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
        <header className="mx-auto flex min-h-14 w-[min(100%-24px,1440px)] flex-wrap items-center justify-between gap-2 border-b border-[#e2e0da] bg-[#f7f6f3] py-2.5 sm:min-h-16 sm:justify-end sm:gap-3 sm:py-0 md:w-[min(100%-48px,1440px)]">
            <div className="flex w-full flex-wrap items-start justify-between gap-2 sm:w-auto sm:items-center sm:justify-end sm:gap-3">
                {user ? (
                    <>
                        <div className="flex shrink-0 items-center gap-2">
                            <Link
                                href="/settings/profile"
                                className="max-w-[130px] truncate text-[13px] font-medium text-[#20211f] transition-colors hover:text-[#555751] sm:max-w-none"
                                title="Настройки профиля"
                            >
                                {user.nickname}
                            </Link>

                            <div ref={notifRef} className="relative">
                                <button
                                    type="button"
                                    onClick={() => {
                                        const next = !notifOpen;
                                        setNotifOpen(next);
                                        if (next) {
                                            void refreshMe();
                                        }
                                    }}
                                    aria-label="Уведомления"
                                    title={
                                        unreadCount > 0
                                            ? `Уведомления (${unreadCount})`
                                            : 'Уведомления'
                                    }
                                    className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] border border-[#e2e0da] bg-white text-[#20211f] transition-colors hover:bg-[#f0efeb]"
                                >
                                    <Bell className="h-4 w-4" />
                                    {unreadCount > 0 && (
                                        <span
                                            aria-hidden="true"
                                            className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#dc2626] ring-2 ring-white"
                                        />
                                    )}
                                </button>

                                {notifOpen && (
                                    <div className="fixed inset-x-3 top-[60px] z-50 rounded-[10px] border border-[#e2e0da] bg-white p-3 shadow-[0_12px_32px_#1718151a] sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-80">
                                        <div className="mb-2 flex items-center justify-between border-b border-[#efeee9] pb-2">
                                            <span className="text-[13px] font-semibold text-[#20211f]">
                                                Уведомления
                                                {unreadCount > 0
                                                    ? ` (${unreadCount})`
                                                    : ''}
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
                                            <div className="max-h-[65vh] space-y-1.5 overflow-y-auto sm:max-h-80">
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
                                                                {getNotificationBadgeLabel(
                                                                    item,
                                                                )}
                                                            </span>
                                                            <span>
                                                                {
                                                                    item.created_at_formatted
                                                                }
                                                            </span>
                                                        </div>
                                                        <div className="mt-0.5 leading-[17px] break-words">
                                                            {item.type ===
                                                            'report_new' ? (
                                                                <>
                                                                    <b>
                                                                        {
                                                                            item.actor_name
                                                                        }
                                                                    </b>{' '}
                                                                    пожаловался(ась):{' '}
                                                                    «
                                                                    {
                                                                        item.submission_title
                                                                    }
                                                                    »
                                                                </>
                                                            ) : item.type ===
                                                              'report_reply' ? (
                                                                <>
                                                                    <b>
                                                                        {
                                                                            item.actor_name
                                                                        }
                                                                    </b>{' '}
                                                                    ответил(а)
                                                                    на вашу
                                                                    жалобу
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <b>
                                                                        {
                                                                            item.actor_name
                                                                        }
                                                                    </b>{' '}
                                                                    в «
                                                                    {
                                                                        item.submission_title
                                                                    }
                                                                    »
                                                                </>
                                                            )}
                                                        </div>
                                                        {item.message && (
                                                            <div className="mt-1 line-clamp-2 text-[11px] break-words text-[#777972]">
                                                                {item.message}
                                                            </div>
                                                        )}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2.5">
                            <Link
                                href="/my-reports"
                                className="inline-flex min-h-8 items-center rounded-[8px] border border-[#e2e0da] bg-white px-2.5 py-1 text-[12px] font-medium text-[#20211f] transition-colors hover:bg-[#f0efeb] sm:min-h-9 sm:px-3 sm:py-1.5 sm:text-[13px]"
                            >
                                Мои жалобы
                            </Link>

                            {isModerator && (
                                <Link
                                    href="/admin"
                                    className="inline-flex min-h-8 items-center rounded-[8px] border border-[#e2e0da] bg-white px-2.5 py-1 text-[12px] font-medium text-[#20211f] transition-colors hover:bg-[#f0efeb] sm:min-h-9 sm:px-3 sm:py-1.5 sm:text-[13px]"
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
                                aria-label="Выйти"
                                title="Выйти"
                                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[8px] border border-[#e2e0da] bg-white text-[#20211f] transition-colors hover:bg-[#f0efeb] sm:h-9 sm:w-9"
                            >
                                <LogOut className="h-4 w-4" />
                            </button>
                            <button
                                type="button"
                                onClick={onOpenCreate}
                                className="inline-flex min-h-8 cursor-pointer items-center rounded-[8px] border border-[#20211f] bg-[#20211f] px-3 py-1 text-[12px] font-medium text-white transition-colors hover:border-[#3b3c39] hover:bg-[#3b3c39] sm:min-h-9 sm:px-3.5 sm:py-1.5 sm:text-[13px]"
                            >
                                ＋ Написать
                            </button>
                        </div>
                    </>
                ) : (
                    <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto sm:gap-2.5">
                        <Link
                            href="/login"
                            className="inline-flex min-h-8 items-center rounded-[8px] border border-[#e2e0da] bg-white px-3 py-1 text-[12px] font-medium text-[#20211f] transition-colors hover:bg-[#f0efeb] sm:min-h-9 sm:py-1.5 sm:text-[13px]"
                        >
                            Войти
                        </Link>
                        <Link
                            href="/register"
                            className="inline-flex min-h-8 items-center rounded-[8px] border border-[#e2e0da] bg-white px-3 py-1 text-[12px] font-medium text-[#20211f] transition-colors hover:bg-[#f0efeb] sm:min-h-9 sm:py-1.5 sm:text-[13px]"
                        >
                            Регистрация
                        </Link>
                        <button
                            type="button"
                            onClick={onOpenCreate}
                            className="inline-flex min-h-8 cursor-pointer items-center rounded-[8px] border border-[#20211f] bg-[#20211f] px-3 py-1 text-[12px] font-medium text-white transition-colors hover:border-[#3b3c39] hover:bg-[#3b3c39] sm:min-h-9 sm:px-3.5 sm:py-1.5 sm:text-[13px]"
                        >
                            ＋ Написать
                        </button>
                    </div>
                )}
            </div>
        </header>
    );
}
