# Anhalt First Year Schedule (PWA)

iOS-style расписание 1 курса — **EIT26-1, EIT26-2, EIT26-3, EIT26-4, BI26-1**, недели 13–17 (23.11 – 26.12.2026), источник — «1-курс итоговое.pdf» (нед. 14–17; нед. 13 сохранена из прошлой версии).
React + Vite + Tailwind, работает офлайн. Сайт: https://karmenova317.github.io/eit26-4-schedule/

## Команды

```bash
npm install          # один раз
npm run dev          # dev-сервер
npm run build        # сборка в dist/
npm run deploy       # git pull + сборка + публикация на GitHub Pages (ветка gh-pages)
npm run parse        # пересобрать public/data/schedule.json из PDF (нужен: pip install -r scripts/requirements.txt)
```

Тест live-статуса: `http://localhost:5173/?now=2026-11-27T10:45` (время Алматы).

## Данные

`public/data/schedule.json` загружается во время работы (без пересборки). Service Worker: **Network-First** для данных,
**Cache-First** для интерфейса. Внизу дня видно «Обновлено: ДД.ММ в ЧЧ:ММ» из `meta.updatedAt`.

## Режим администратора

- Вход: значок замка внизу настроек **или** тройной тап по строке «группа · Неделя N» в шапке.
- Пары: «+ Добавить пару» внизу дня, «Изменить / Дублировать / Удалить» на карточке.
- Выходные: «Сделать выходным» внизу дня (пары этой даты удаляются у всех групп).
- Новые недели: настройки → «Недели» → «+ Добавить неделю» (пустая или копия любой недели). Там же удаляется последняя.
- Публикация объединяет ваши правки с тем, что уже есть на сайте. Если одно и то же изменили с двух сторон,
  приложение покажет эти места и не опубликует, пока вы не проверите.
- Пароль по умолчанию: `eit26admin`. Смена: `printf 'НОВЫЙ_ПАРОЛЬ' | shasum -a 256` → вставить хэш в
  `ADMIN_PASSWORD_SHA256` в `src/lib/admin.js` → `npm run deploy`.
- «Опубликовать для всех» коммитит `schedule.json` через GitHub Contents API в `gh-pages` (живой сайт) и `main`.
  Нужен Fine-Grained Token: github.com/settings/personal-access-tokens/new → Repository access: Only select
  repositories → `eit26-4-schedule` → Permissions → Contents: **Read and write** → Generate.
