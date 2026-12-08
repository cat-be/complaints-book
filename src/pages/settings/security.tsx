import { useEffect, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import SettingsLayout from '@/layouts/settings/layout';
import { apiJson, ApiRequestError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { navigate } from '@/lib/router';

export default function Security() {
    const { user, ready } = useAuth();
    const passwordInput = useRef<HTMLInputElement>(null);
    const currentPasswordInput = useRef<HTMLInputElement>(null);

    const [currentPassword, setCurrentPassword] = useState('');
    const [password, setPassword] = useState('');
    const [passwordConfirmation, setPasswordConfirmation] = useState('');
    const [processing, setProcessing] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        if (ready && !user) {
            navigate('/login');
        }
    }, [ready, user]);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setProcessing(true);
        setErrors({});

        try {
            const res = await apiJson<{ message: string }>(
                '/settings/password',
                'PUT',
                {
                    current_password: currentPassword,
                    password,
                    password_confirmation: passwordConfirmation,
                },
            );
            setCurrentPassword('');
            setPassword('');
            setPasswordConfirmation('');
            toast.success(res.message);
        } catch (err) {
            setCurrentPassword('');
            setPassword('');
            setPasswordConfirmation('');
            if (err instanceof ApiRequestError) {
                const flat: Record<string, string> = {};
                for (const [k, v] of Object.entries(err.errors)) {
                    if (v[0]) flat[k] = v[0];
                }
                if (Object.keys(flat).length === 0) {
                    flat.current_password = err.message;
                }
                setErrors(flat);
                if (flat.password) passwordInput.current?.focus();
                if (flat.current_password) currentPasswordInput.current?.focus();
            } else {
                toast.error('Не удалось обновить пароль.');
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
                    title="Смена пароля"
                    description="Укажите текущий и новый пароль (минимум 8 символов)"
                />

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="grid gap-2">
                        <Label htmlFor="current_password">Текущий пароль</Label>

                        <PasswordInput
                            id="current_password"
                            ref={currentPasswordInput}
                            name="current_password"
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            className="mt-1 block w-full"
                            autoComplete="current-password"
                            placeholder="Текущий пароль"
                        />

                        <InputError message={errors.current_password} />
                    </div>

                    <div className="grid gap-2">
                        <Label htmlFor="password">Новый пароль</Label>

                        <PasswordInput
                            id="password"
                            ref={passwordInput}
                            name="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="mt-1 block w-full"
                            autoComplete="new-password"
                            placeholder="Новый пароль"
                        />

                        <InputError message={errors.password} />
                    </div>

                    <div className="grid gap-2">
                        <Label htmlFor="password_confirmation">
                            Повторите новый пароль
                        </Label>

                        <PasswordInput
                            id="password_confirmation"
                            name="password_confirmation"
                            value={passwordConfirmation}
                            onChange={(e) =>
                                setPasswordConfirmation(e.target.value)
                            }
                            className="mt-1 block w-full"
                            autoComplete="new-password"
                            placeholder="Повторите новый пароль"
                        />

                        <InputError message={errors.password_confirmation} />
                    </div>

                    <div className="flex items-center gap-4">
                        <Button
                            disabled={processing}
                            data-test="update-password-button"
                        >
                            Сохранить пароль
                        </Button>
                    </div>
                </form>
            </div>
        </SettingsLayout>
    );
}
