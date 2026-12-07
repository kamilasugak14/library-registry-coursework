# Інтернет-реєстр програмних бібліотек

Веб-застосунок для централізованої каталогізації програмних бібліотек різних мов програмування:
повнотекстовий пошук і фільтрація, порівняння бібліотек, оцінки та відгуки, модерація записів
адміністратором, перевірка репозиторіїв через GitHub API.

Курсова робота з дисципліни «Курсова робота з програмної інженерії», КПІ ім. Ігоря Сікорського, 2026.

## Технології

| Шар | Засоби |
|---|---|
| Клієнт (SPA) | React 18, React Router 6, Axios, Tailwind CSS 3, Vite 5 |
| Сервер (REST API) | Node.js 20 LTS, Express 4, Sequelize 6, Joi, JWT, bcrypt, Winston, Nodemailer |
| База даних | PostgreSQL 16 (SQLite – для тестів і локальної демонстрації) |
| Документація API | OpenAPI 3.0, Swagger UI (`/api/docs`) |
| Тестування | Jest + Supertest (сервер), Vitest + Testing Library (клієнт), node:test (спільний пакет) |
| Якість коду | ESLint (Airbnb), Prettier |
| Розгортання | Docker, Docker Compose, nginx, GitHub Actions |

## Структура репозиторію

```
library-registry/
├── shared/            спільні константи, правила валідації, алгоритм порівняння версій (LCS)
├── server/            REST API
│   ├── src/
│   │   ├── gateway/   middleware (JWT, RBAC, валідація, помилки) і побудова маршрутів
│   │   ├── modules/   auth, users, libraries, moderation, reviews, bookmarks, notifications, admin
│   │   ├── integrations/  GitHubVerifier, MailClient
│   │   ├── db/        моделі Sequelize, ініціалізація схеми, демонстраційні дані
│   │   └── docs/      генерація специфікації OpenAPI
│   └── tests/         модульні та інтеграційні тести
├── client/            SPA на React
│   ├── src/           api, components, context, hooks, pages, utils
│   └── tests/         тести компонентів і сторінок
├── scripts/backup.sh  щодобове резервне копіювання PostgreSQL
├── docker-compose.yml       production
└── docker-compose.dev.yml   development
```

Кожен серверний модуль побудовано за шаблоном **Controller → Manager → Repository**:
контролер описує маршрути та HTTP-відповіді, менеджер містить бізнес-логіку,
репозиторій інкапсулює запити до БД.

## Швидкий старт у Docker (production)

```bash
cp .env.example .env          # змініть DB_PASSWORD, JWT_SECRET, ADMIN_PASSWORD
docker compose up -d --build
docker compose exec server node src/db/seed.js   # необов'язково: демонстраційні дані
```

Застосунок: <http://localhost>, документація API: <http://localhost/api/docs>.

## Локальна розробка

Потрібні Node.js 20 LTS і PostgreSQL 16 (або Docker для бази даних).

```bash
npm install
cp .env.example server/.env   # параметри підключення до PostgreSQL
npm run seed                  # створення схеми та демонстраційних даних
npm run dev:server            # API на http://localhost:3000
npm run dev:client            # клієнт на http://localhost:5173
```

Повністю контейнеризоване середовище розробки з гарячим перезавантаженням:

```bash
docker compose -f docker-compose.dev.yml up
```

### Демонстрація без PostgreSQL

```bash
npm install
npm run demo:seed     # SQLite-файл server/data/demo.sqlite
npm run demo:server
npm run dev:client
```

Облікові записи демонстраційних даних:

| Роль | E-mail | Пароль |
|---|---|---|
| Адміністратор | admin@registry.local | Admin12345! |
| Користувач | olena.koval@example.com (та інші `*@example.com`) | User12345! |

## Тести та якість коду

```bash
npm test               # усі тести (shared, server, client)
npm run test:coverage  # з покриттям коду
npm run lint           # ESLint
npm run build          # production-збірка клієнта
```

## Резервне копіювання

Сервіс `backup` у `docker-compose.yml` щодня о 03:00 створює стиснену копію БД у каталозі
`backups/` і зберігає останні 7 копій. Відновлення:

```bash
gunzip -c backups/registry_<дата>.sql.gz | docker compose exec -T db psql -U registry library_registry
```

## Основні змінні оточення

Повний перелік – у файлі `.env.example`.

| Змінна | Призначення |
|---|---|
| `DB_DIALECT` | `postgres` (основна СУБД) або `sqlite` |
| `JWT_SECRET` | секрет підпису токенів (обов'язковий у production) |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD` | поштовий сервер; без `SMTP_HOST` листи лише журналюються. Приклад для Gmail – у `.env.example`, перевірка: `npm run mail:check -- адреса@gmail.com` |
| `GITHUB_VERIFY`, `GITHUB_TOKEN` | перевірка URL репозиторіїв через GitHub API |
| `CACHE_TTL_MS` | час життя кешу результатів пошуку |
