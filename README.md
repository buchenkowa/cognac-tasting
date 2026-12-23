# Cognac Tasting Club

Закрытый рейтинг для трёх дегустаторов: персональные ссылки, оценки 1–10, комментарии, общий рейтинг и отдельная панель организатора.

## Стек

- React 18 + TypeScript + Vite
- Supabase (Postgres, RPC, RLS, Auth)
- GitHub Pages через GitHub Actions

## 1. Создать Supabase-проект

1. Создайте проект на https://supabase.com/.
2. Откройте SQL Editor и выполните `supabase/schema.sql`.
3. Перед выполнением замените `REPLACE_WITH_SECRET_1..3` на три уникальных секрета. Сгенерировать каждый можно командой `openssl rand -hex 32`.
4. Сохраните исходные секреты: в базе хранятся только их SHA-256-хеши. Не публикуйте их в репозитории и не отправляйте в общий чат.
5. В Authentication → Users создайте отдельного пользователя-организатора с email и паролем.
6. Скопируйте UUID этого пользователя и выполните:
   ```sql
   insert into public.admins(user_id) values ('UUID_ИЗ_AUTH_USERS');
   ```
7. В Authentication → URL Configuration добавьте адрес GitHub Pages в Site URL и Redirect URLs.

## 2. Настроить локально

```bash
cp .env.example .env.local
```

В `.env.local` укажите Project URL и anon/public key из Supabase → Project Settings → API.

```bash
npm install
npm run dev
```

Для production-сборки:

```bash
npm run build
```

## 3. Опубликовать на GitHub Pages

1. Создайте GitHub-репозиторий с именем `cognac-tasting` (или измените `base` в `vite.config.ts` на `/<имя-репозитория>/`).
2. Загрузите файлы проекта в ветку `main`.
3. В Settings → Pages выберите **GitHub Actions**.
4. В Settings → Secrets and variables → Actions добавьте:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Дождитесь успешного workflow **Deploy to GitHub Pages**.

Сайт будет доступен по адресу `https://ВАШ_GITHUB_USERNAME.github.io/cognac-tasting/`.

## 4. Персональные ссылки

После публикации добавьте к адресу сайта query-параметр `?t=` и соответствующий секрет:

- `https://ВАШ_GITHUB_USERNAME.github.io/cognac-tasting/?t=SECRET_1`
- `https://ВАШ_GITHUB_USERNAME.github.io/cognac-tasting/?t=SECRET_2`
- `https://ВАШ_GITHUB_USERNAME.github.io/cognac-tasting/?t=SECRET_3`

Выдавайте каждую ссылку только соответствующему участнику. Ссылка — это пароль: любой, кто её получил, может действовать от имени этого участника. При утечке замените секрет и соответствующий хеш в `tasters`.

## 5. Панель организатора

Откройте `https://ВАШ_GITHUB_USERNAME.github.io/cognac-tasting/#/admin` и войдите под пользователем Supabase Auth, UUID которого добавлен в `public.admins`.

## Безопасность

- В таблицах включён RLS; прямой доступ к данным для anon/authenticated закрыт.
- Участники читают и записывают данные только через RPC-функции, проверяющие хеш персонального секрета.
- Оценки других участников возвращаются только после того, как текущий дегустатор сохранил собственную оценку для этого коньяка.
- `anon` key предназначен для клиентского приложения. Никогда не добавляйте `service_role` key в frontend, `.env` или GitHub Pages.
- Для production желательно включить rate limiting/защиту от перебора на уровне Supabase/edge gateway и настроить резервное копирование.

## Ограничения первой версии

- Один рейтинг на пару «коньяк + дегустатор»; повторное сохранение заменяет предыдущую оценку.
- Число голосов и средний балл скрыты до вашей собственной оценки, чтобы не влиять на независимость дегустации; итоговым считается рейтинг с 3 голосами.
- Удаление коньяка администратором удаляет связанные оценки.
- История изменений и несколько сессий дегустации не поддерживаются.
