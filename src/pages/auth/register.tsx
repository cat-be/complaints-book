import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import AuthLayout from '@/layouts/auth-layout';
import { ApiRequestError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { navigate } from '@/lib/router';

export default function Register() {
    const { register } = useAuth();
    const [nickname, setNickname] = useState('');
    const [characterId, setCharacterId] = useState('');
    const [password, setPassword] = useState('');
    const [passwordConfirmation, setPasswordConfirmation] = useState('');
    const [processing, setProcessing] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setProcessing(true);
        setErrors({});

        try {
            await register({
                nickname,
                character_id: characterId,
                password,
                password_confirmation: passwordConfirmation,
            });
            toast.success('Регистрация завершена.');
            navigate('/');
        } catch (err) {
            setPassword('');
            setPasswordConfirmation('');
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
                setErrors({ nickname: 'Не удалось зарегистрироваться.' });
            }
        } finally {
            setProcessing(false);
        }
    };

    return (
        <AuthLayout
            title="Регистрация"
            description="Укажите имя, ID персонажа и пароль"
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
                            required
                            minLength={2}
                            maxLength={32}
                            autoFocus
                            tabIndex={1}
                            autoComplete="username"
                            name="nickname"
                            value={nickname}
                            onChange={(e) => setNickname(e.target.value)}
                            placeholder="Ваше имя"
                            className="h-10 rounded-[8px] border-[#e2e0da] bg-white text-[#20211f] placeholder:text-[#777972]"
                        />
                        <InputError message={errors.nickname} />
                    </div>

                    <div className="grid gap-2">
                        <Label
                            htmlFor="character_id"
                            className="text-[13px] font-medium text-[#555751]"
                        >
                            ID персонажа
                        </Label>
                        <Input
                            id="character_id"
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]+"
                            required
                            maxLength={12}
                            tabIndex={2}
                            autoComplete="off"
                            name="character_id"
                            value={characterId}
                            onChange={(e) => setCharacterId(e.target.value)}
                            placeholder="Например: 1080554"
                            className="h-10 rounded-[8px] border-[#e2e0da] bg-white text-[#20211f] placeholder:text-[#777972]"
                        />
                        <p className="text-[12px] leading-[18px] text-[#777972]">
                            ID нужно взять со страницы «Мой кот / Моя кошка».
                        </p>
                        <InputError message={errors.character_id} />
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
                            required
                            minLength={8}
                            tabIndex={3}
                            autoComplete="new-password"
                            name="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Не менее 8 символов"
                            className="h-10 rounded-[8px] border-[#e2e0da] bg-white text-[#20211f] placeholder:text-[#777972]"
                        />
                        <InputError message={errors.password} />
                    </div>

                    <div className="grid gap-2">
                        <Label
                            htmlFor="password_confirmation"
                            className="text-[13px] font-medium text-[#555751]"
                        >
                            Повторите пароль
                        </Label>
                        <PasswordInput
                            id="password_confirmation"
                            required
                            minLength={8}
                            tabIndex={4}
                            autoComplete="new-password"
                            name="password_confirmation"
                            value={passwordConfirmation}
                            onChange={(e) =>
                                setPasswordConfirmation(e.target.value)
                            }
                            placeholder="Повторите пароль"
                            className="h-10 rounded-[8px] border-[#e2e0da] bg-white text-[#20211f] placeholder:text-[#777972]"
                        />
                        <InputError message={errors.password_confirmation} />
                    </div>

                    <Button
                        type="submit"
                        className="mt-2 min-h-10 w-full cursor-pointer rounded-[8px] border border-[#20211f] bg-[#20211f] text-white hover:bg-[#3b3c39]"
                        tabIndex={5}
                        disabled={processing}
                        data-test="register-user-button"
                    >
                        {processing && <Spinner />}
                        Зарегистрироваться
                    </Button>
                </div>

                <div className="border-t border-[#efeee9] pt-4 text-center text-[13px] text-[#555751]">
                    Уже есть аккаунт?{' '}
                    <TextLink
                        href="/login"
                        tabIndex={6}
                        className="font-medium text-[#20211f]"
                    >
                        Войти
                    </TextLink>
                </div>
            </form>
        </AuthLayout>
    );
}
