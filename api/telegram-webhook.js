import { timingSafeEqual } from 'node:crypto';
import { formatExtras, generateExtras } from '../server/ai.js';
import { findPreset, formatForecast, geocode, getForecast, escapeHtml } from '../server/weather.js';

// Сюди Telegram надсилає кожне повідомлення, яке люди пишуть боту (вебхук, див. README).

export const MY_CITY = '📍 Моє місто';

export const KEYBOARD = {
  keyboard: [
    [{ text: 'Одеса' }, { text: 'Дніпро' }, { text: 'Київ' }],
    [{ text: 'Ужгород' }, { text: 'Харків' }, { text: MY_CITY }],
  ],
  resize_keyboard: true,
  is_persistent: true,
  input_field_placeholder: 'Оберіть місто або напишіть назву',
};

const WELCOME = [
  '👋 Привіт! Я покажу погоду зараз і прогноз на завтра.',
  '',
  'Оберіть місто кнопкою нижче або просто напишіть назву будь-якого міста українською чи англійською, наприклад <i>Львів</i> або <i>Bucharest</i>.',
].join('\n');

const ASK_CITY = '✍️ Напишіть назву міста українською або англійською, наприклад <i>Чернівці</i>, <i>Constanța</i> чи <i>Doha</i>.';

// Привітання, які не треба шукати як назву міста (є, наприклад, село Hello у Буркіна-Фасо).
const GREETINGS = new Set([
  'hello', 'hi', 'hey', 'good morning', 'good evening', 'start', 'help', 'menu',
  'привіт', 'привiт', 'вітаю', 'добрий день', 'доброго дня', 'добрий вечір', 'доброго ранку', 'меню', 'старт',
  'привет', 'здравствуйте', 'добрый день', 'добрый вечер', 'доброе утро',
  'salut', 'buna', 'bună', 'buna ziua', 'bună ziua',
]);
const isGreeting = (text) => GREETINGS.has(text.toLowerCase().replace(/[!.,?)\s]+$/u, '').trim());

function secretOk(request) {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!expected) return true; // без секрету працює, але краще задати (див. README)
  const got = request.headers.get('x-telegram-bot-api-secret-token') ?? '';
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function telegram(method, payload) {
  try {
    const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      console.error(`Telegram ${method} ${response.status}: ${body.description || 'no description'}`);
    }
  } catch (error) {
    // Лише назва помилки: її текст міг би містити адресу з токеном.
    console.error(`Telegram ${method} failed:`, error.name);
  }
}

const say = (chatId, text) =>
  telegram('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', reply_markup: KEYBOARD, link_preview_options: { is_disabled: true } });

// Порада, побажання й передбачення від ШІ. Якщо ШІ не відповів, прогноз однаково надсилаємо.
async function extrasFor(city, forecast) {
  try {
    return formatExtras(await generateExtras(city, forecast));
  } catch (error) {
    console.error('AI error:', error.message);
    return '';
  }
}

// Повертає текст відповіді на повідомлення (окремо, щоб легко тестувати).
export async function answer(text) {
  const input = (text ?? '').trim();
  if (!input) return ASK_CITY;
  if (input.startsWith('/start') || input.startsWith('/help')) return WELCOME;
  if (input === MY_CITY || input.toLowerCase() === 'моє місто') return ASK_CITY;
  if (input.startsWith('/') || isGreeting(input)) return WELCOME;
  if (input.length > 100) return '🤔 Задовга назва. Напишіть лише назву міста.';

  try {
    const city = findPreset(input) ?? (await geocode(input));
    if (!city) {
      return `🤷 Не знайшов місто «${escapeHtml(input)}». Перевірте назву або спробуйте англійською.`;
    }
    const forecast = await getForecast(city);
    return formatForecast(city, forecast) + (await extrasFor(city, forecast));
  } catch (error) {
    console.error('Weather error:', error.message);
    return '⚠️ Сервіс погоди зараз не відповідає. Спробуйте ще раз за хвилину.';
  }
}

export async function POST(request) {
  if (!secretOk(request)) return new Response('forbidden', { status: 403 });

  let update;
  try {
    update = await request.json();
  } catch {
    return new Response('ok'); // Telegram не має повторювати зіпсований запит
  }

  const message = update.message;
  const chatId = message?.chat?.id;
  if (chatId) {
    await telegram('sendChatAction', { chat_id: chatId, action: 'typing' });
    await say(chatId, await answer(message.text));
  }

  // Завжди 200, інакше Telegram повторюватиме те саме повідомлення.
  return new Response('ok');
}
