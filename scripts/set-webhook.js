// Один раз повідомляє Telegram, куди надсилати повідомлення боту.
// Запуск:
//   TELEGRAM_BOT_TOKEN=... TELEGRAM_WEBHOOK_SECRET=... node scripts/set-webhook.js https://ваш-сайт.vercel.app

const [site] = process.argv.slice(2);
const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;

if (!site || !token) {
  console.error('Використання: TELEGRAM_BOT_TOKEN=... TELEGRAM_WEBHOOK_SECRET=... node scripts/set-webhook.js https://ваш-сайт.vercel.app');
  process.exit(1);
}

const api = (method, payload) =>
  fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).then((r) => r.json());

const url = `${site.replace(/\/+$/, '')}/api/telegram-webhook`;

console.log('setWebhook:', await api('setWebhook', {
  url,
  ...(secret ? { secret_token: secret } : {}),
  allowed_updates: ['message'],
  drop_pending_updates: true,
}));

console.log('setMyCommands:', await api('setMyCommands', {
  commands: [{ command: 'start', description: 'Показати кнопки з містами' }],
}));

console.log('getWebhookInfo:', await api('getWebhookInfo', {}));
