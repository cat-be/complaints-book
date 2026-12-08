import { useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { apiJson, ApiRequestError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { navigate } from '@/lib/router';

export default function DeleteUser() {
    const { logout } = useAuth();
    const passwordInput = useRef<HTMLInputElement>(null);
    const [password, setPassword] = useState('');
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState<string | undefined>(undefined);

    const handleDelete = async (e: FormEvent) => {
        e.preventDefault();
        setProcessing(true);
        setError(undefined);

        try {
            await apiJson('/settings/profile', 'DELETE', { password });
            logout();
            toast.success('Аккаунт удалён.');
            navigate('/');
        } catch (err) {
            if (err instanceof ApiRequestError) {
                setError(err.errors.password?.[0] ?? err.message);
            } else {
                setError('Не удалось удалить аккаунт.');
            }
            passwordInput.current?.focus();
        } finally {
            setProcessing(false);
        }
    };

    return (
        <div className="space-y-6">
            <Heading
                variant="small"
                title="Удаление аккаунта"
                description="Удалить ваш аккаунт и связанные данные"
            />
            <div className="space-y-4 rounded-lg border border-red-100 bg-red-50 p-4">
                <div className="relative space-y-0.5 text-red-700">
                    <p className="font-medium">Внимание</p>
                    <p className="text-sm">
                        Действие необратимо. После удаления войти в аккаунт
                        больше не получится.
                    </p>
                </div>

                <Dialog>
                    <DialogTrigger asChild>
                        <Button
                            variant="destructive"
                            data-test="delete-user-button"
                        >
                            Удалить аккаунт
                        </Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogTitle>
                            Вы уверены, что хотите удалить аккаунт?
                        </DialogTitle>
                        <DialogDescription>
                            Введите текущий пароль для подтверждения удаления
                            аккаунта.
                        </DialogDescription>

                        <form onSubmit={handleDelete} className="space-y-6">
                            <div className="grid gap-2">
                                <Label htmlFor="password" className="sr-only">
                                    Пароль
                                </Label>

                                <PasswordInput
                                    id="password"
                                    name="password"
                                    ref={passwordInput}
                                    value={password}
                                    onChange={(e) =>
                                        setPassword(e.target.value)
                                    }
                                    placeholder="Пароль"
                                    autoComplete="current-password"
                                />

                                <InputError message={error} />
                            </div>

                            <DialogFooter className="gap-2">
                                <DialogClose asChild>
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        onClick={() => {
                                            setPassword('');
                                            setError(undefined);
                                        }}
                                    >
                                        Отмена
                                    </Button>
                                </DialogClose>

                                <Button
                                    type="submit"
                                    variant="destructive"
                                    disabled={processing}
                                    data-test="confirm-delete-user-button"
                                >
                                    Удалить
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            </div>
        </div>
    );
}
