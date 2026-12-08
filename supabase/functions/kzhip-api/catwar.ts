export async function verifyCatWarCharacter(
    characterId: string,
): Promise<{ valid: boolean; message: string | null }> {
    if (!/^\d{1,12}$/.test(characterId)) {
        return {
            valid: false,
            message: 'ID персонажа должен состоять только из цифр (например, 1080554).',
        };
    }

    const urls = [
        `https://catwar.net/cat${characterId}`,
        `https://catwar.su/cat${characterId}`,
    ];

    let reachedAnyMirror = false;

    for (const url of urls) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        try {
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    'User-Agent': 'KZHIP-Verification/1.0',
                },
                signal: controller.signal,
            });

            if (!response.ok) {
                continue;
            }

            reachedAnyMirror = true;
            const body = await response.text();

            if (body.includes('Ошибка! Нет такого игрока')) {
                return {
                    valid: false,
                    message: 'Персонаж с таким ID не найден на CatWar.',
                };
            }

            if (body.includes('class="view-profile"') || body.includes('Профиль игрока ')) {
                return { valid: true, message: null };
            }
        } catch {
            continue;
        } finally {
            clearTimeout(timer);
        }
    }

    if (reachedAnyMirror) {
        return {
            valid: false,
            message: 'Не удалось подтвердить существование персонажа с этим ID на CatWar.',
        };
    }

    return {
        valid: false,
        message: 'Сервер CatWar сейчас недоступен для проверки ID. Попробуйте чуть позже.',
    };
}
