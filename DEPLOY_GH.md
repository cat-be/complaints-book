# Деплой КЖИП (`KZHIP_GH`) на GitHub Pages + Supabase

Эта копия проекта работает **полностью без Laravel и без VPS**:
- **Фронтенд (React + Vite)** собирается в статические файлы (`dist/`) и бесплатно хостится на **GitHub Pages**.
- **Бэкенд и хранение файлов** работают через облачную **Supabase Edge Function** (`supabase/functions/kzhip-api`) и **Supabase Storage** (бакет `kzhip-evidence`), используя вашу существующую базу в схеме `kzhip`.

---

## Шаг 1. Задеплоить серверную функцию в Supabase

Откройте терминал в папке `KZHIP_GH`:

1. Войдите в свой аккаунт Supabase (откроется браузер для подтверждения):
   ```powershell
   npx supabase login
   ```
2. Свяжите папку с вашим проектом Supabase:
   ```powershell
   npx supabase link --project-ref cpvvpoxgsoznyiizxzbt
   ```
3. Задайте секрет для подписи сессий пользователей (один раз):
   ```powershell
   npx supabase secrets set KZHIP_JWT_SECRET="любая_длинная_случайная_строка_минимум_32_символа" --project-ref cpvvpoxgsoznyiizxzbt
   ```
4. Задеплойте Edge Function `kzhip-api`:
   ```powershell
   npx supabase functions deploy kzhip-api --project-ref cpvvpoxgsoznyiizxzbt --no-verify-jwt
   ```

*(Бакет `kzhip-evidence` в Supabase Storage создастся автоматически при первой загрузке файла.)*

---

## Шаг 2. Проверить работу локально

1. Запустите локальный просмотр:
   ```powershell
   npm run dev
   ```
2. Откройте адрес из терминала (обычно `http://localhost:5173`) — сайт уже подключится к вашей реальной базе в Supabase (`Карп`, сферы, обращения, уведомления, проверка CatWar).

---

## Шаг 3. Опубликовать на GitHub Pages

1. Создайте новый репозиторий на GitHub (например, `kzhip`).
2. Инициализируйте git в папке `KZHIP_GH` и отправьте файлы на GitHub:
   ```powershell
   git init
   git add .
   git commit -m "Initial static KZHIP"
   git branch -M main
   git remote add origin https://github.com/ВАШ_НИК/kzhip.git
   git push -u origin main
   ```
3. В репозитории на GitHub откройте **Settings → Pages**:
   - В блоке **Build and deployment → Source** выберите **GitHub Actions**.
4. Откройте вкладку **Actions** — workflow `Deploy to GitHub Pages` (из файла `.github/workflows/deploy.yml`) автоматически соберёт `dist/` и опубликует сайт.
5. Через 1–2 минуты сайт откроется по адресу `https://ВАШ_НИК.github.io/kzhip/`.
