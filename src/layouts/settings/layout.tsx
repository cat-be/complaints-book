import type { PropsWithChildren } from 'react';
import Heading from '@/components/heading';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Link, useLocation } from '@/lib/router';
import { cn } from '@/lib/utils';

const sidebarNavItems = [
    { title: 'Профиль', href: '/settings/profile' },
    { title: 'Пароль', href: '/settings/security' },
];

export default function SettingsLayout({ children }: PropsWithChildren) {
    const location = useLocation();

    return (
        <div className="min-h-screen bg-[#f7f6f3] text-[#20211f]">
            <div className="mx-auto w-[min(100%-32px,960px)] py-8">
                <div className="mb-4">
                    <Link
                        href="/"
                        className="text-[13px] font-medium text-[#555751] hover:text-[#20211f]"
                    >
                        ← Вернуться в КЖиП
                    </Link>
                </div>

                <div className="rounded-[12px] border border-[#e2e0da] bg-white p-6 shadow-[0_1px_2px_#20211f0a]">
                    <Heading
                        title="Настройки"
                        description="Управление профилем и паролем"
                    />

                    <div className="mt-4 flex flex-col lg:flex-row lg:space-x-10">
                        <aside className="w-full max-w-xl lg:w-48">
                            <nav
                                className="flex flex-col space-y-1"
                                aria-label="Настройки"
                            >
                                {sidebarNavItems.map((item) => (
                                    <Button
                                        key={item.href}
                                        size="sm"
                                        variant="ghost"
                                        asChild
                                        className={cn('w-full justify-start', {
                                            'bg-muted':
                                                location.pathname === item.href,
                                        })}
                                    >
                                        <Link href={item.href}>
                                            {item.title}
                                        </Link>
                                    </Button>
                                ))}
                            </nav>
                        </aside>

                        <Separator className="my-6 lg:hidden" />

                        <div className="flex-1 md:max-w-2xl">
                            <section className="max-w-xl space-y-10">
                                {children}
                            </section>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
