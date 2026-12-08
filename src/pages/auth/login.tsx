import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import AuthLayout from '@/layouts/auth-layout';
import { ApiRequestError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { navigate } from '@/lib/router';

export default function Login() {
    const { login } = useAuth();
    const [nickname, setNickname] = useState('');
    const [password, setPassword] = useState('');
    const [remember, setRemember] = useState(true);
    const [processing, setProcessing] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setProcessing(true);
        setErrors({});

        try {
            await login({ nickname, password, remember });
            toast.success('С возвращением!');
            navigate('/');
        } catch (err) {
            setPassword('');
            if (err instanceof ApiRequestError) {
                const flat: Record<string, string> = {};
                for (const [k, v] of Object.entries(err.errors)) {
                    if (v[0]) flat[k] = v[0];
                }
                if (Object.keys(flat).length === 0) {
                    flat.nickname = err.message;
                }
                setErrors(flat);
            } else {
                setErrors({ nickname: 'Не удалось войти.' });
            }
        } finally {
            setProcessing(false);
        }
    };

    return (
        <AuthLayout
            title="Вход"
            description="Введите ваше имя и пароль для входа"
        >
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
                <div className="grid gap-4">
                    <div className="grid gap-2">
                        <Label
                            htmlFor="nickname"
                            className="text-[13px] font-medium text-[#555751]"
                        >
                            Имя
                        </Label>
                        <Input
                            id="nickname"
                            type="text"
                            name="nickname"
                            value={nickname}
                            onChange={(e) => setNickname(e.target.value)}
                            required
                            minLength={2}
                            maxLength={32}
                            autoFocus
                            tabIndex={1}
                            autoComplete="username"
                            placeholder="Ваше имя"
                            className="h-10 rounded-[8px] border-[#e2e0da] bg-white text-[#20211f] placeholder:text-[#777972]"
                        />
                        <InputError message={errors.nickname} />
                    </div>

                    <div className="grid gap-2">
                        <Label
                            htmlFor="password"
                            className="text-[13px] font-medium text-[#555751]"
                        >
                            Пароль
                        </Label>
                        <PasswordInput
                            id="password"
                            name="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            minLength={8}
                            tabIndex={2}
                            autoComplete="current-password"
                            placeholder="Пароль"
                            className="h-10 rounded-[8px] border-[#e2e0da] bg-white text-[#20211f] placeholder:text-[#777972]"
                        />
                        <InputError message={errors.password} />
                    </div>

                    <div className="flex items-center space-x-2.5 pt-1">
                        <Checkbox
                            id="remember"
                            name="remember"
                            checked={remember}
                            onCheckedChange={(v) => setRemember(Boolean(v))}
                            tabIndex={3}
                            className="border-[#cfcdc6]"
                        />
                        <Label
                            htmlFor="remember"
                            className="text-[13px] font-normal text-[#555751]"
                        >
                            Запомнить меня
                        </Label>
                    </div>

                    <Button
                        type="submit"
                        className="mt-2 min-h-10 w-full cursor-pointer rounded-[8px] border border-[#20211f] bg-[#20211f] text-white hover:bg-[#3b3c39]"
                        tabIndex={4}
                        disabled={processing}
                        data-test="login-button"
                    >
                        {processing && <Spinner />}
                        Войти
                    </Button>
                </div>

                <p className="text-center text-[12px] text-[#777972]">
                    Забыли пароль? Обратитесь к верху для сброса.
                </p>

                <div className="border-t border-[#efeee9] pt-4 text-center text-[13px] text-[#555751]">
                    Ещё нет аккаунта?{' '}
                    <TextLink
                        href="/register"
                        tabIndex={5}
                        className="font-medium text-[#20211f]"
                    >
                        Зарегистрироваться
                    </TextLink>
                </div>
            </form>
        </AuthLayout>
    );
}
