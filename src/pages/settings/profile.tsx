import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import DeleteUser from '@/components/delete-user';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import SettingsLayout from '@/layouts/settings/layout';
import { apiJson, ApiRequestError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { navigate } from '@/lib/router';
import type { User } from '@/types';

export default function Profile() {
    const { user, ready, setUser } = useAuth();
    const [nickname, setNickname] = useState(user?.nickname ?? '');
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState<string | undefined>(undefined);

    useEffect(() => {
        if (ready && !user) {
            navigate('/login');
        }
    }, [ready, user]);

    useEffect(() => {
        if (user?.nickname) {
            setNickname(user.nickname);
        }
    }, [user?.nickname]);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setProcessing(true);
        setError(undefined);

        try {
            const res = await apiJson<{ message: string; user: User }>(
                '/settings/profile',
                'PATCH',
                { nickname },
            );
            setUser(res.user);
            toast.success(res.message);
        } catch (err) {
            if (err instanceof ApiRequestError) {
                setError(err.errors.nickname?.[0] ?? err.message);
            } else {
                setError('Не удалось обновить профиль.');
            }
        } finally {
            setProcessing(false);
        }
    };

    return (
        <SettingsLayout>
            <div className="space-y-6">
                <Heading
                    variant="small"
                    title="Профиль"
                    description="Обновите ваше имя"
                />

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="grid gap-2">
                        <Label htmlFor="nickname">Имя</Label>

                        <Input
                            id="nickname"
                            className="mt-1 block w-full"
                            value={nickname}
                            onChange={(e) => setNickname(e.target.value)}
                            name="nickname"
                            required
                            minLength={2}
                            maxLength={32}
                            autoComplete="username"
                            placeholder="Ваше имя"
                        />

                        <InputError className="mt-2" message={error} />
                    </div>

                    <div className="grid gap-2">
                        <Label htmlFor="character_id">ID персонажа</Label>

                        <Input
                            id="character_id"
                            className="mt-1 block w-full bg-muted"
                            value={user?.character_id ?? ''}
                            readOnly
                            disabled
                        />
                    </div>

                    <div className="flex items-center gap-4">
                        <Button
                            disabled={processing}
                            data-test="update-profile-button"
                        >
                            Сохранить
                        </Button>
                    </div>
                </form>
            </div>

            <DeleteUser />
        </SettingsLayout>
    );
}
