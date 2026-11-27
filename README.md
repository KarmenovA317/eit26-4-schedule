# EIT26-4 · Расписание (PWA)

iOS-style расписание группы **EIT26-4**, недели 13–17 (23.11.2026 – 26.12.2026). React + Vite + Tailwind, работает офлайн.

## Команды

```bash
npm install          # один раз
npm run dev          # dev-сервер (доступен и с телефона в той же Wi-Fi сети)
npm run build        # сборка в dist/ (~0.1 с)
npm run preview      # локально проверить продакшн-сборку + Service Worker
```

Тест live-статуса в любое время: `http://localhost:5173/?now=2026-11-27T10:45` (время Алматы).

## Деплой за минуту

**Vercel** (Vite определяется автоматически):

```bash
npx vercel --prod
```

**GitHub Pages**: запушить репозиторий в ветку `main`, затем в Settings → Pages → Source выбрать **GitHub Actions**. Workflow `.github/workflows/deploy.yml` соберёт и опубликует `dist/`. `base: './'` уже настроен, поэтому работает и по адресу `user.github.io/repo/`.

## Добавить на экран «Домой» (iPhone)

1. Открыть ссылку в **Safari**.
2. Нажать «Поделиться» → **«На экран „Домой“»** → «Добавить».
3. Запустить один раз с интернетом — после этого расписание открывается мгновенно и без сети.

## Данные

`src/data/schedule.json` генерируется из PDF скриптом `scripts/parse_schedule.py` (по геометрии ячеек таблицы, с учётом объединённых ячеек и «переехавших» столбцов немецкого):

```bash
pip install -r scripts/requirements.txt
npm run parse
```
