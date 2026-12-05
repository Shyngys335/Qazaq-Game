# QAZAQ GAME — лабораторная работа №4

Веб-приложение для знакомства с казахскими национальными играми. Клиентская часть — HTML/CSS/JavaScript, сервер — Node.js + Express REST API, база данных — PostgreSQL (Neon).

## Структура
- `index.html`, `Main(Index).html` — главная страница.
- `login.html`, `register.html`, `profile.html` — вход, регистрация и профиль.
- `feedback.html` — предложения и обратная связь.
- `admin.html`, `admin.js`, `admin.css` — панель управления.
- `asyk-atu.html`, `bes-asyk.html`, `togyz-kumalak.html` — статьи об играх.
- `script.js`, `api-ui.js`, `api-ui.css` — клиентская логика, Loader и уведомления.
- `server/server.js` — Express REST API и раздача сайта.
- `server/db.js` — подключение PostgreSQL.
- `server/schema.sql` — схема таблиц и начальные игры.
- `render.yaml` — конфигурация развёртывания Render.

## Публикация: Render + Neon

Проект настроен так, чтобы Render раздавал и сайт, и API с одного домена. Это позволяет использовать сессии входа без отдельного домена GitHub Pages.

### 1. Подготовить GitHub
1. Распакуйте проект.
2. Убедитесь, что `.env.local`, `server/.env`, `.git`, `node_modules` и пользовательские `uploads` не добавляются в Git.
3. Отправьте изменения в репозиторий GitHub `Shyngys335/Qazaq-Game` (commit и push).

### 2. Создать Web Service на Render
1. Откройте https://render.com/ и войдите через GitHub.
2. Нажмите **New** → **Web Service**.
3. Подключите репозиторий `Shyngys335/Qazaq-Game`.
4. Если Render предлагает Blueprint из `render.yaml`, можно использовать его. Иначе укажите вручную:
   - Runtime: `Node`
   - Root Directory: `server`
   - Build Command: `npm ci`
   - Start Command: `npm start`
5. В Environment добавьте переменные:
   - `NODE_ENV` = `production`
   - `DATABASE_URL` = строка подключения Neon (лучше pooled connection string).
   - `SESSION_SECRET` = длинная случайная секретная строка.
6. Нажмите **Create Web Service** и дождитесь статуса **Live**.
7. Откройте адрес Render. Должно появиться `QAZAQ GAME: сервер работает!`.
8. Затем откройте на этом же домене `/api/games`. Должен появиться JSON со списком игр.

### 3. Ссылка для преподавателя
Используйте основной адрес Render вида `https://имя-сервиса.onrender.com` — он открывает сам сайт. Страницы регистрации, входа, профиля и API работают на том же домене. GitHub Pages можно оставить как статическую копию, но для полной проверки используйте ссылку Render.

### 4. Назначить владельца
1. Зарегистрируйте пользователя через опубликованный сайт.
2. В Neon SQL Editor выполните запрос, заменив email на email этого аккаунта:
   `UPDATE Users SET Role = 'Owner' WHERE Email = 'ВАШ_EMAIL';`
3. Выйдите и войдите снова. После этого аккаунт получит доступ владельца к панели управления.

## Локальный запуск
1. Установите Node.js.
2. В `server/.env` укажите `DATABASE_URL` Neon и `SESSION_SECRET` (можно создать файл на основе `server/.env.example`).
3. В терминале откройте папку `server`, выполните `npm ci`, затем `npm start`.
4. Откройте `http://localhost:3000`.

## REST API
| Метод | Endpoint | Назначение |
|---|---|---|
| GET | `/api/games` | Список игр |
| GET | `/api/games/:id` | Игра по ID |
| POST | `/api/register` | Регистрация |
| POST | `/api/login` | Авторизация |
| GET | `/api/me` | Текущий пользователь |
| POST | `/api/logout` | Выход |
| POST | `/api/feedback` | Отправка предложения |
| GET | `/api/my-feedback` | Предложения пользователя |
| GET | `/api/feedback` | Предложения для админ-панели |
| PATCH | `/api/feedback/:id/status` | Изменение статуса |
| POST/PUT/DELETE | `/api/games...` | Управление играми |
| GET | `/api/admin/...` | Данные админ-панели |
| GET | `/api/my-progress` | Прогресс чтения |
| POST | `/api/progress/start` | Начать изучение |
| POST | `/api/progress/complete` | Завершить изучение |

## Ограничения бесплатного размещения
- Бесплатный Render может приостанавливать сервис после периода без запросов; первый запрос после паузы иногда выполняется дольше.
- Файлы, загружаемые на локальный диск Render (`uploads/`), могут исчезнуть после перезапуска или повторного развёртывания. Для постоянного хранения пользовательских фотографий потребуется отдельное облачное хранилище.
- Сессии хранятся в памяти процесса и могут сбрасываться при перезапуске сервиса.
- Старую базу SQL Server можно оставить как резервную копию; опубликованная версия использует PostgreSQL Neon.

## Безопасность
Не добавляйте `.env`, `.env.local`, пароли, `DATABASE_URL` или другие секреты в GitHub. Используйте переменные окружения Render.
