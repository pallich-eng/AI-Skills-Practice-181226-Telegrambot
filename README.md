# Чебуреки: сайт із формою замовлення + бот погоди

React + Vite, серверні функції Vercel, повідомлення в Telegram.
Той самий бот показує погоду: див. розділ «Бот погоди».

## Як проходить замовлення

1. `src/OrderForm.jsx` перевіряє поля й надсилає їх на `/api/order`.
2. `api/order.js` ще раз перевіряє дані, відсіює ботів, рахує ліміт з IP і кладе замовлення в чергу `orders`.
3. `api/queues/telegram.js` бере замовлення з черги й надсилає в Telegram.

| Що | Як працює |
|---|---|
| Черга | Vercel Queues (beta). Замовлення зберігається до 7 днів |
| Повторна відправка | Через 10 с, 20 с, 40 с і далі, щонайбільше через годину |
| Telegram 429 | Чекаємо не менше, ніж вказав Telegram (`retry_after`) |
| CAPTCHA | Vercel BotID, невидима для людей |
| Захист від спаму | Приховане поле-пастка, BotID і ліміт |
| Ліміт з однієї IP | 5 замовлень за 10 хвилин |
| Повторні заявки | Однакове замовлення протягом 10-хвилинного вікна приходить один раз |

Якщо черга недоступна, замовлення йде в Telegram напряму.
Повторну спробу робить той деплой, який прийняв замовлення, тому після зміни токена старі замовлення з черги підуть зі старим токеном.

## Налаштування Vercel

1. Environment Variables: `TELEGRAM_BOT_TOKEN` і `TELEGRAM_CHAT_ID`. Після зміни потрібен Redeploy.
2. Напишіть своєму боту `/start`.
3. Firewall → Configure → New Rule. Без цього правила ліміт рахується лише в пам'яті окремої функції й легко обходиться.
   - If: `@vercel/firewall`, Rate limit ID: `order`
   - Rate Limit: Fixed Window, 600 секунд, 5 запитів, ключ IP
   - Збережіть і натисніть Review Changes → Publish

## Бот погоди

1. Людина натискає `/start`, бот показує 6 кнопок: Одеса, Дніпро, Київ, Ужгород, Харків, 📍 Моє місто.
2. Кнопка міста або назва, написана текстом (українською чи англійською), приходить на `api/telegram-webhook.js`.
3. Функція знаходить координати міста в [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api) (для 5 міст із кнопок координати вже записані в `server/weather.js`).
4. Бере прогноз в [Open-Meteo](https://open-meteo.com/en/docs): безкоштовно, без ключа.
5. Передає короткий прогноз ШІ (`server/ai.js`), який пише унікальні порада щодо погоди, побажання гарного дня з компліментом і передбачення на день.
6. Надсилає відповідь: погода зараз, сьогодні мін/макс, завтра на весь день (ніч, ранок, день, вечір, опади, вітер, схід і захід сонця) і текст від ШІ.

Прогноз приходить одразу, а побажання від ШІ — окремим повідомленням через кілька секунд (безкоштовні моделі бувають повільні). Якщо ШІ не відповів за 55 с (`AI_TIMEOUT_MS`) або ключ не заданий, приходить лише прогноз.

### ШІ: налаштування

1. Отримайте безкоштовний ключ Gemini: https://aistudio.google.com/apikey → Create API key.
2. Vercel → Settings → Environment Variables: `AI_API_KEY` = цей ключ. Потім Redeploy.
3. Ключ Kilo замість Gemini: `AI_API_KEY` = ключ Kilo, `AI_BASE_URL` = `https://api.kilo.ai/api/gateway`, `AI_MODEL` можна не задавати: тоді береться `kilo-auto/free` (Kilo сам обирає безкоштовну модель), або вкажіть будь-яка модель зі списку https://api.kilo.ai/api/gateway/models.
4. Необов'язково: `AI_MODEL` (за замовчуванням `gemini-3.8-flash`) і `AI_BASE_URL`, якщо хочете інший OpenAI-сумісний сервіс (Groq, OpenRouter, OpenAI).

### Вебхук: навіщо

Telegram сам не знає, що повідомлення боту треба передавати на Vercel. Вебхук — це адреса, яку ми один раз повідомляємо Telegram: «усі нові повідомлення боту надсилай POST-запитом сюди». Функція на Vercel не працює постійно, вона прокидається лише на такий запит, тому без вебхука бот мовчатиме.

`TELEGRAM_WEBHOOK_SECRET` — пароль, який Telegram додає до кожного запиту в заголовку. Функція відкидає запити без нього, тож ніхто інший не зможе слати «повідомлення» від імені Telegram.

### Вебхук: як налаштувати (один раз)

1. Vercel → Settings → Environment Variables: додайте `TELEGRAM_WEBHOOK_SECRET` (будь-який випадковий рядок, лише `A-Z a-z 0-9 _ -`). Потім Redeploy.
2. Відкрийте в браузері (підставте свій токен, адресу сайту й секрет):
   ```
   https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://<сайт>.vercel.app/api/telegram-webhook&secret_token=<SECRET>&allowed_updates=["message"]
   ```
   Має прийти `"ok":true, "description":"Webhook was set"`.
   Або те саме з комп'ютера: `TELEGRAM_BOT_TOKEN=... TELEGRAM_WEBHOOK_SECRET=... node scripts/set-webhook.js https://<сайт>.vercel.app` (ще й додасть команду `/start` у меню бота).
3. Перевірка: `https://api.telegram.org/bot<TOKEN>/getWebhookInfo` — поле `url` має бути вашим, `last_error_message` порожнє.
4. Напишіть боту `/start`.

Адреса — продакшн-домен Vercel (не preview-посилання з хешем). Якщо бот колись працював через polling (`getUpdates`), після вебхука polling перестане отримувати повідомлення — так і має бути.

## Локально

```
npm install
npm run dev
npm test
```

`npm run dev` показує сторінку без серверних функцій.

Компоненти в `src/react-bits` взято з [React Bits](https://github.com/DavidHDev/react-bits), ліцензія MIT + Commons Clause лежить поруч.
