# Blackjack Assistant

Telegram Mini App + бот + математический движок для анализа игры в блэкджек.

Приложение считает **точные** вероятности и математическое ожидание по правилам стола и
по картам, которые реально вышли из шуза. Оно показывает, у какого действия лучшее
ожидание, и объясняет, почему. Оно не предсказывает следующую карту и не обещает выигрыша.

> Хотите запустить бота и приложение на сервере, чтобы работали 24/7?
> Отдельная пошаговая инструкция: **[DEPLOYMENT.md](DEPLOYMENT.md)**.

---

## Содержание

1. [Что это за приложение](#1-что-это-за-приложение)
2. [Требования](#2-требования)
3. [Установка Node.js](#3-установка-nodejs)
4. [Установка зависимостей](#4-установка-зависимостей)
5. [Создание Telegram-бота и получение BOT_TOKEN](#5-создание-telegram-бота-и-получение-bot_token)
6. [Настройка .env](#6-настройка-env)
7. [Настройка базы данных](#7-настройка-базы-данных)
8. [Запуск frontend](#8-запуск-frontend)
9. [Запуск backend](#9-запуск-backend)
10. [Запуск бота](#10-запуск-бота)
11. [Настройка Telegram Mini App](#11-настройка-telegram-mini-app)
12. [Production deployment](#12-production-deployment)
13. [Docker](#13-docker)
14. [Как обновлять приложение](#14-как-обновлять-приложение)
15. [Как менять настройки](#15-как-менять-настройки)
16. [Как выпускать новые версии](#16-как-выпускать-новые-версии)
17. [Структура проекта](#17-структура-проекта)
18. [Математика: что точно, а что симуляция](#18-математика-что-точно-а-что-симуляция)
19. [Тесты](#19-тесты)
20. [Решение проблем](#20-решение-проблем)

---

## 1. Что это за приложение

Пользователь открывает бота → нажимает **🎰 Открыть Blackjack Assistant** → открывается
Mini App. Внутри:

| Раздел | Что делает |
| --- | --- |
| **Стол** | Ввод карт в одно касание, рекомендация действия, EV каждого варианта, вероятности win/lose/push/bust, вероятности следующей карты |
| **Колода** | Deck Tracker: сколько каждой карты осталось, penetration, ручная отметка вышедших карт, Running/True Count по 5 системам + своя |
| **Статистика** | Раздачи, победы, поражения, push, средний результат, средний EV, максимумы, графики банка / win rate / EV, экспорт JSON и CSV |
| **Инструменты** | Симулятор (до 1 000 000 раздач), генератор таблиц Basic Strategy, калькулятор вероятностей, управление банком, история раздач с разбором каждой |
| **Настройки** | Все правила стола, Simple/Advanced режим, язык (ru/en), виброотклик, анимации, формат чисел, хранение и очистка истории |

Правила стола, которые влияют на расчёты: число колод 1–8, S17/H17, выплата 3:2 / 6:5 / 1:1,
double (любые две / 9–11 / 10–11 / запрещён), double after split, surrender (нет / late / early),
максимум сплитов, пересплит тузов, добор к разделённым тузам, страховка,
American (с закрытой картой) / European (ENHC).

---

## 2. Требования

- **Node.js 20.11 или новее** (проверено на 24 LTS) и npm 10+
- Git
- Для production: домен с **HTTPS** — Telegram открывает Mini App только по https
- Опционально: Docker и Docker Compose
- Опционально: PostgreSQL (для локальной разработки достаточно SQLite, он уже настроен)

Всё остальное ставится через `npm install`.

---

## 3. Установка Node.js

**Windows**

```bash
winget install OpenJS.NodeJS.LTS --scope user
```

Затем закройте и снова откройте терминал, чтобы обновился `PATH`.

**macOS**

```bash
brew install node@22
```

**Linux (Debian/Ubuntu)**

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs
```

Проверка:

```bash
node -v && npm -v
```

Должно вывести версию 20.11+ и 10+.

---

## 4. Установка зависимостей

Из корня репозитория:

```bash
npm install
```

Это один монорепозиторий на npm workspaces — команда ставит зависимости сразу для движка,
backend, бота и frontend.

> **npm 11.17+**: новые версии npm по умолчанию блокируют install-скрипты зависимостей.
> В `package.json` уже есть поле `allowScripts` для `esbuild` и `prisma` — они нужны.
> Если npm всё же предупредит про непокрытые скрипты, выполните:
> ```bash
> npm approve-scripts esbuild prisma @prisma/client @prisma/engines
> ```

Сгенерируйте Prisma Client (нужно один раз и после каждого изменения схемы):

```bash
npm run db:generate
```

---

## 5. Создание Telegram-бота и получение BOT_TOKEN

1. Откройте в Telegram [@BotFather](https://t.me/BotFather).
2. Отправьте `/newbot`.
3. Введите отображаемое имя, например `Blackjack Assistant`.
4. Введите username, обязательно заканчивающийся на `bot`, например `my_blackjack_assist_bot`.
5. BotFather пришлёт токен вида `123456789:AAE...`. Это и есть `BOT_TOKEN`.

Токен можно посмотреть повторно: `/mybots` → выберите бота → **API Token**.

> **Токен — это пароль от бота.** Он живёт только в `.env` на сервере, никогда не попадает
> во frontend-бандл и не коммитится в git (`.env` в `.gitignore`).
> Если токен утёк — `/revoke` у BotFather.

Полезные команды BotFather:

- `/setdescription` — описание бота
- `/setabouttext` — короткий текст в профиле
- `/setuserpic` — аватар

---

## 6. Настройка .env

```bash
cp .env.example .env
```

Затем откройте `.env` и заполните. Минимум для локального запуска:

```dotenv
BOT_TOKEN=123456789:AAE...          # из BotFather
WEBAPP_URL=http://localhost:5173    # для production — ваш https-адрес
DATABASE_URL=file:./prisma/dev.db   # SQLite, ничего ставить не нужно
VITE_API_URL=http://localhost:3001  # адрес backend для frontend
ALLOW_DEV_AUTH=true                 # только для разработки
CORS_ORIGINS=http://localhost:5173
```

Полный список переменных с комментариями — в [`.env.example`](.env.example).

Важное про переменные:

| Переменная | Кто читает | Зачем |
| --- | --- | --- |
| `BOT_TOKEN` | бот и backend | бот работает через него; backend проверяет им подпись `initData` |
| `WEBAPP_URL` | бот | адрес, который открывает кнопка Mini App |
| `VITE_API_URL` | frontend | адрес API. Если оставить пустым — приложение работает полностью локально, без сервера |
| `ALLOW_DEV_AUTH` | backend | разрешает заголовок `Authorization: dev <id>` для запуска в обычном браузере. **В production сервер откажется стартовать, если оставить `true`** |
| `CORS_ORIGINS` | backend | список origin через запятую, которым разрешены запросы к API |

`VITE_*` — единственные переменные, которые попадают в браузер. `BOT_TOKEN` в браузер не
попадает никогда.

---

## 7. Настройка базы данных

### SQLite (по умолчанию, для разработки)

Ничего устанавливать не нужно:

```bash
npm run db:generate
npm run db:push
```

Файл базы появится в `apps/backend/prisma/dev.db`.

### PostgreSQL (для production)

1. Поднимите PostgreSQL (или используйте `docker compose up -d postgres`).
2. Пропишите в `.env`:

   ```dotenv
   DATABASE_URL=postgresql://blackjack:blackjack@localhost:5432/blackjack?schema=public
   ```

3. Примените схему для Postgres:

   ```bash
   npm run db:generate --workspace @bja/backend -- --schema prisma/schema.postgres.prisma
   npm exec --workspace @bja/backend -- prisma migrate deploy --schema prisma/schema.postgres.prisma
   ```

Модели в обеих схемах одинаковые, отличается только `datasource`. Схемы лежат в
`apps/backend/prisma/`.

Посмотреть содержимое базы:

```bash
npm run db:studio --workspace @bja/backend
```

---

## 8. Запуск frontend

```bash
npm run dev:frontend
```

Откроется на <http://localhost:5173>. В обычном браузере приложение полностью работоспособно:
Telegram SDK деградирует мягко, вместо темы Telegram используется собственная тёмная.

Сборка production-бандла:

```bash
npm run build --workspace @bja/frontend      # результат в apps/frontend/dist
npm run preview --workspace @bja/frontend    # локальный просмотр сборки
```

---

## 9. Запуск backend

```bash
npm run dev:backend
```

Поднимется на <http://localhost:3001>. Проверка:

```bash
curl http://localhost:3001/api/health
```

API (все пути, кроме `/api/health`, требуют заголовок авторизации):

| Метод | Путь | Что делает |
| --- | --- | --- |
| `GET` | `/api/health` | проверка живости, без авторизации |
| `GET` | `/api/me` | профиль пользователя и число сохранённых раздач |
| `GET` / `PUT` | `/api/settings` | настройки пользователя |
| `GET` / `POST` | `/api/hands` | история раздач (постранично) / запись раздачи |
| `GET` / `DELETE` | `/api/hands/:id` | одна раздача / удалить одну |
| `DELETE` | `/api/hands` | очистить всю историю |
| `GET` | `/api/stats` | агрегированная статистика |
| `GET` | `/api/export?format=json\|csv` | выгрузка истории |

Авторизация: `Authorization: tma <initData>`. Backend проверяет HMAC-SHA256 подпись
Telegram на **каждом** запросе и срок жизни `auth_date`. Клиенту никогда не верят на слово.
В разработке дополнительно принимается `Authorization: dev <id>`.

Сборка и запуск:

```bash
npm run build --workspace @bja/backend
npm run start --workspace @bja/backend
```

---

## 10. Запуск бота

```bash
npm run dev:bot
```

Бот работает через long polling — никакой публичный адрес для него не нужен.
Команды: `/start` и `/help`.

> Telegram открывает Mini App **только по https**. Если `WEBAPP_URL` не https, бот
> предупредит в логе и покажет обычную ссылку вместо кнопки Mini App.

Чтобы проверить Mini App локально прямо в Telegram, поднимите туннель:

```bash
# вариант 1
npx cloudflared tunnel --url http://localhost:5173
# вариант 2
npx localtunnel --port 5173
```

Скопируйте выданный https-адрес в `WEBAPP_URL` и в `CORS_ORIGINS`, перезапустите бота.

### Всё сразу

```bash
npm run dev        # frontend + backend + бот
npm run dev:app    # только frontend + backend
```

---

## 11. Настройка Telegram Mini App

1. В [@BotFather](https://t.me/BotFather) отправьте `/newapp`.
2. Выберите своего бота.
3. Введите название, описание и картинку 640×360.
4. В поле **Web App URL** укажите https-адрес frontend (тот же, что в `WEBAPP_URL`).
5. Задайте короткое имя (short name) — по нему приложение будет доступно по прямой ссылке
   `https://t.me/<bot_username>/<short_name>`.

Кнопка меню в чате настраивается автоматически при старте бота (`setChatMenuButton`),
если `WEBAPP_URL` — https. Вручную это же делается через `/setmenubutton`.

Проверьте: `/start` → кнопка **🎰 Открыть Blackjack Assistant** → приложение открывается
внутри Telegram, подхватывает тему, работает кнопка «Назад».

---

## 12. Production deployment

> **Полная пошаговая инструкция — в [DEPLOYMENT.md](DEPLOYMENT.md):** выбор хостинга,
> аренда сервера, DNS, автоматический https, бэкапы, мониторинг и что делать, если упало.
> Ниже — краткая версия для тех, у кого сервер уже настроен.

Готовый production-стек поднимается одной командой и работает 24/7:

```bash
cp .env.production.example .env   # заполнить
bash deploy/deploy.sh
```

`docker-compose.prod.yml` поднимает Caddy (сам получает и продлевает сертификаты
Let's Encrypt), Postgres, API, статику и бота. Наружу открыты только 80 и 443, у каждого
сервиса health-check и `restart: unless-stopped`, схема базы применяется транзакционной
миграцией.

### Что нужно для ручного развёртывания

- домен с https для frontend (например `https://bj.example.com`)
- домен или тот же домен с путём для backend (например `https://api.example.com`)
- PostgreSQL

### Порядок

1. **Frontend.** Соберите с правильным адресом API — он вшивается в бандл на этапе сборки:

   ```bash
   VITE_API_URL=https://api.example.com npm run build --workspace @bja/frontend
   ```

   Отдайте содержимое `apps/frontend/dist` любым статическим хостингом
   (nginx, Netlify, Vercel, Cloudflare Pages, GitHub Pages). Нужен SPA-fallback на
   `index.html` — готовый конфиг лежит в `apps/frontend/nginx.conf`.

2. **Backend.** На сервере:

   ```dotenv
   NODE_ENV=production
   BOT_TOKEN=<реальный токен>
   ALLOW_DEV_AUTH=false
   CORS_ORIGINS=https://bj.example.com
   DATABASE_URL=postgresql://...
   ```

   ```bash
   npm ci
   npm run db:generate --workspace @bja/backend -- --schema prisma/schema.postgres.prisma
   npm run db:push     --workspace @bja/backend -- --schema prisma/schema.postgres.prisma
   npm run build --workspace @bja/backend
   npm run start --workspace @bja/backend
   ```

   Сервер **сам откажется стартовать** в production, если `BOT_TOKEN` пуст или
   `ALLOW_DEV_AUTH` включён.

3. **Бот.** `WEBAPP_URL=https://bj.example.com`, затем `npm run start --workspace @bja/bot`.

4. Процессы держите под systemd, pm2 или Docker (см. ниже).

### Чек-лист безопасности

- [ ] `.env` не в git и не в образе (он в `.gitignore` и `.dockerignore`)
- [ ] `ALLOW_DEV_AUTH=false`
- [ ] `CORS_ORIGINS` — только ваш домен, без `*`
- [ ] backend за https
- [ ] `RATE_LIMIT_MAX` соответствует нагрузке (по умолчанию 300 запросов в минуту на пользователя)
- [ ] пароль PostgreSQL изменён с дефолтного

---

## 13. Docker

В репозитории два compose-файла:

| Файл | Для чего |
| --- | --- |
| `docker-compose.yml` | локальные эксперименты: порты наружу, `db push`, без TLS |
| `docker-compose.prod.yml` | production: Caddy с автоматическим https, health-check'и, ротация логов, лимиты памяти, миграции — см. [DEPLOYMENT.md](DEPLOYMENT.md) |

Локальный вариант одной командой:

```bash
cp .env.example .env      # заполните BOT_TOKEN, WEBAPP_URL, VITE_API_URL, CORS_ORIGINS
docker compose up -d --build
```

Поднимутся четыре сервиса:

| Сервис | Порт | Что это |
| --- | --- | --- |
| `postgres` | 5432 | база; данные в именованном томе `postgres-data` |
| `backend` | 3001 | API; при старте сам применяет схему к базе |
| `frontend` | 8080 | собранный бандл под nginx |
| `bot` | — | long polling, портов не занимает |

Полезное:

```bash
docker compose logs -f backend
docker compose down          # остановить, данные сохранятся
docker compose down -v       # остановить и удалить базу
```

> `VITE_API_URL` вшивается в бандл на этапе сборки образа. После его изменения
> frontend нужно пересобрать: `docker compose up -d --build frontend`.

---

## 14. Как обновлять приложение

```bash
git pull
npm install                 # если менялись зависимости
npm run db:generate         # если менялась схема Prisma
npm run db:push             # применить изменения схемы к базе
npm run verify              # typecheck + тесты + сборка
```

`npm run verify` — единственная команда, которую стоит запускать перед деплоем: она
проверяет типы во всех четырёх пакетах, прогоняет тесты и собирает production-бандлы.

Через Docker:

```bash
git pull
docker compose up -d --build
```

---

## 15. Как менять настройки

**Пользовательские настройки** (правила стола, язык, режим, системы счёта) меняются прямо
в приложении, вкладка **Настройки**. Они сохраняются в `localStorage` устройства и, если
backend доступен, дублируются на сервер — так они переживают переустановку.

**Настройки развёртывания** — в `.env`. После изменения:

- backend и бот в dev-режиме перезапускаются сами (`tsx watch`);
- в production перезапустите процессы;
- изменения `VITE_*` требуют пересборки frontend.

**Значения по умолчанию для новых пользователей** — в коде:

| Что | Где |
| --- | --- |
| правила стола по умолчанию | `packages/engine/src/rules.ts` → `DEFAULT_RULES` |
| готовые пресеты столов | `packages/engine/src/rules.ts` → `RULE_PRESETS` |
| системы счёта | `packages/engine/src/counting.ts` → `COUNTING_SYSTEMS` |
| значения интерфейса по умолчанию | `apps/frontend/src/store/settings.ts` → `defaults` |
| тексты интерфейса (ru/en) | `apps/frontend/src/lib/i18n.ts` |
| тексты бота (ru/en) | `apps/bot/src/messages.ts` |
| цвета и токены | `apps/frontend/src/index.css` + `tailwind.config.js` |

---

## 16. Как выпускать новые версии

1. Обновите номер версии:
   - `package.json` в корне,
   - `APP_VERSION` в `apps/frontend/src/screens/SettingsScreen.tsx` (показывается в «О приложении»).
2. `npm run verify` — всё должно быть зелёным.
3. Закоммитьте и поставьте тег:

   ```bash
   git commit -am "release: v1.1.0"
   git tag v1.1.0
   git push --follow-tags
   ```

4. Задеплойте по разделу 12 или 13.

Данные пользователей переживают обновление: ключи в `localStorage` версионированы
(`bja.settings.v1`, `bja.table.v1`, `bja.session.v1`). При несовместимом изменении формата
поднимайте номер в имени ключа — старые данные будут проигнорированы, а не сломают приложение.

---

## 17. Структура проекта

```
blackjack-assistant/
├─ packages/
│  └─ engine/                    @bja/engine — математика, без UI и без зависимостей
│     ├─ src/
│     │  ├─ types.ts             типы предметной области
│     │  ├─ cards.ts             ранги, значения, разбор ввода
│     │  ├─ rules.ts             правила стола, пресеты, описание
│     │  ├─ hand.ts              подсчёт очков, тузы, блэкджек, перебор
│     │  ├─ deck.ts              состав шуза, penetration, вероятности карт
│     │  ├─ dealer.ts            точное распределение исходов дилера
│     │  ├─ analysis.ts          EV каждого действия, рекомендация, страховка
│     │  ├─ strategy.ts          генератор таблиц Basic Strategy
│     │  ├─ counting.ts          Hi-Lo, KO, Zen, Omega II, Hi-Opt I, своя
│     │  ├─ simulator.ts         Monte Carlo, до миллионов раздач
│     │  └─ bankroll.ts          Kelly, риск разорения, дисперсия, N0
│     └─ test/                   136 тестов на движок
├─ apps/
│  ├─ backend/                   Fastify + Prisma
│  │  ├─ src/telegram.ts         проверка подписи initData
│  │  ├─ src/auth.ts             авторизация запросов
│  │  ├─ src/routes.ts           API и агрегация статистики
│  │  └─ prisma/                 схемы SQLite и PostgreSQL
│  ├─ bot/                       grammY, только вход в Mini App
│  └─ frontend/                  React + TypeScript + Vite + Tailwind
│     └─ src/
│        ├─ telegram/            типизированная обёртка над Telegram SDK
│        ├─ store/               zustand: настройки, стол, сессия
│        ├─ workers/             Web Worker для симуляции и таблиц стратегии
│        ├─ components/          UI-примитивы, графики, панели анализа
│        └─ screens/             экраны приложения
├─ deploy/                       production-развёртывание
│  ├─ env.sh                     безопасное чтение .env без его исполнения
│  ├─ Caddyfile                  TLS и проксирование двух доменов
│  ├─ bootstrap-server.sh        разовая подготовка чистого сервера
│  ├─ deploy.sh                  деплой и обновление с проверкой health
│  ├─ backup.sh                  бэкап базы с ротацией
│  └─ restore.sh                 восстановление из бэкапа
├─ .github/workflows/ci.yml      typecheck, тесты, сборка, сборка образов
├─ docker-compose.yml            локальный стек
├─ docker-compose.prod.yml       production-стек
├─ DEPLOYMENT.md                 инструкция по развёртыванию
├─ .env.example                  локальная конфигурация
└─ .env.production.example       production-конфигурация
```

Движок не знает ни про React, ни про Telegram, ни про базу: он принимает данные и
возвращает числа и коды. Тексты для пользователя живут только во frontend и в боте —
поэтому интерфейс двуязычный, а движок не содержит ни одной строки на человеческом языке.

---

## 18. Математика: что точно, а что симуляция

Приложение всегда явно помечает, откуда взялось число.

### Точный расчёт (`Точный расчёт` в интерфейсе)

Полный перебор по фактическому составу оставшегося шуза, без Monte Carlo:

- распределение итогов дилера — перебор всех последовательностей добора с мемоизацией;
- EV действий hit / stand / double — полный перебор дерева добора игрока;
- вероятности следующей карты, перебора, блэкджека — прямо из состава колоды;
- EV страховки, Running и True Count;
- таблицы Basic Strategy — каждая клетка решается движком под ваши правила,
  а не копируется из справочника.

Две оговорки, которые приложение не скрывает:

1. Распределение дилера считается один раз по составу колоды на момент решения и не
   пересчитывается заново для каждой гипотетической прикупленной игроком карты.
   Так делают все практические калькуляторы; расхождение — меньше 0.5% EV.
   Точный режим включается флагом `exactDealerPerNode` в `analyzeHand`, и в тестах
   проверено, что оба режима сходятся.
2. EV сплита считает две руки независимыми (классическое приближение) и учитывает
   пересплиты до лимита стола.

### Симуляция (`Симуляция` в интерфейсе)

Только раздел **Симулятор**: реальный шуз, реальный penetration, игра по сгенерированной
движком базовой стратегии, счёт и спред ставок. Рядом с результатом всегда указано,
сколько раздач сыграно. Миллион раздач считается примерно за полсекунды в Web Worker,
интерфейс при этом не подвисает.

Оба метода проверены друг против друга: тест `consistency.test.ts` считает EV раздачи
полным перебором всех стартовых раскладов и сравнивает с Monte Carlo на 400 000 раздач.

---

## 19. Тесты

```bash
npm test                                # движок, 136 тестов
npm run test --workspace @bja/backend   # backend, 24 теста
npm run typecheck                       # типы во всех четырёх пакетах
npm run verify                          # всё вместе + сборка
```

Что покрыто:

- подсчёт очков, тузы (в том числе A,A,A,A,7), блэкджек, перебор;
- распределение исходов дилера сверено с опубликованными значениями для одной колоды
  (2 → 35.30%, 6 → 42.08%, 10 → 21.43%, A → 11.65% перебора);
- S17 против H17, American против ENHC, страховка на богатой десятками колоде;
- вероятности win/lose/push складываются в единицу для каждого действия;
- рекомендации: stand на 20, double на 11, split тузов, никогда не split десяток,
  surrender 16 против 10 и отсутствие surrender там, где стол его не даёт;
- влияние правил: запрет double, лимит сплитов, отсутствие DAS, выплата 6:5;
- composition-dependent поведение: вероятность перебора растёт на колоде без мелких карт;
- генератор Basic Strategy сверен с классической таблицей 6D H17 DAS LS;
- счёт: Hi-Lo, IRC для KO, True Count, свои значения, баланс систем;
- симулятор: детерминированность по seed, house edge в известном коридоре, доля
  блэкджеков и перебора, реакция на penetration, спред ставок, страховка;
- банкролл: Kelly, риск разорения, N0, предупреждения о некорректных вводных;
- backend: проверка подписи `initData` (подмена данных, чужой токен, просроченный
  `auth_date`, отсутствие пользователя), валидация payload, агрегация статистики.

---

## 20. Решение проблем

**Кнопка в боте открывает браузер, а не Mini App.**
`WEBAPP_URL` не https. Telegram открывает Mini App только по https — поднимите туннель
или задеплойте frontend.

**В приложении «Сервер недоступен».**
Backend не запущен, либо `VITE_API_URL` указывает не туда, либо origin frontend не внесён
в `CORS_ORIGINS`. История при этом не теряется: она хранится на устройстве и уходит на
сервер, когда он снова отвечает.

**API отвечает 401.**
Вне Telegram нужен `ALLOW_DEV_AUTH=true`. Внутри Telegram — проверьте, что `BOT_TOKEN` у
backend тот же, что у бота: подпись `initData` считается именно им.

**`Environment variable not found: DATABASE_URL`.**
Prisma не видит `.env`. Запускайте команды из корня репозитория или задайте переменную явно.

**npm ругается на install-скрипты.**
```bash
npm approve-scripts esbuild prisma @prisma/client @prisma/engines
```

**TypeScript жалуется на два разных типа Vite.**
В корневом `package.json` есть `overrides` с одной версией Vite на весь монорепозиторий.
Если ошибка вернулась — удалите `node_modules` и `package-lock.json` и поставьте заново.

---

## Ответственность

Это инструмент анализа. Он считает вероятности и математическое ожидание по правилам и
известным картам. Ожидание — это среднее на большой дистанции, а не предсказание
конкретной раздачи: даже у оптимального действия исход остаётся случайным, и в подавляющем
большинстве конфигураций стола преимущество остаётся у казино. Приложение честно показывает
это в разделах «Управление банком» и «Симулятор» и не обещает выигрыша.

Проверьте, что использование подобных инструментов допустимо в вашей юрисдикции и в
конкретном заведении.
