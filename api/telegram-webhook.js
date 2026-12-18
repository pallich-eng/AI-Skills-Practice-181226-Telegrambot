import { timingSafeEqual } from 'node:crypto';
import { waitUntil } from '@vercel/functions';
import { aiConfigured, formatExtras, generateExtras } from '../server/ai.js';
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

// Порада, побажання й передбачення від ШІ. Якщо ШІ не відповів, прогноз однаково вже надіслано.
async function extrasFor(city, forecast) {
  try {
    return formatExtras(await generateExtras(city, forecast)).trim();
  } catch (error) {
    console.error('AI error:', error.message);
    return '';
  }
}

// Відповідь на повідомлення: text — одразу, followUp — текст від ШІ, який може прийти пізніше.
export async function reply(text) {
  const input = (text ?? '').trim();
  const only = (t) => ({ text: t, followUp: null });
  if (!input) return only(ASK_CITY);
  if (input.startsWith('/start') || input.startsWith('/help')) return only(WELCOME);
  if (input === MY_CITY || input.toLowerCase() === 'моє місто') return only(ASK_CITY);
  if (input.startsWith('/') || isGreeting(input)) return only(WELCOME);
  if (input.length > 100) return only('🤔 Задовга назва. Напишіть лише назву міста.');

  try {
    const city = findPreset(input) ?? (await geocode(input));
    if (!city) return only(`🤷 Не знайшов місто «${escapeHtml(input)}». Перевірте назву або спробуйте англійською.`);
    const forecast = await getForecast(city);
    return { text: formatForecast(city, forecast), followUp: aiConfigured() ? () => extrasFor(city, forecast) : null };
  } catch (error) {
    console.error('Weather error:', error.message);
    return only('⚠️ Сервіс погоди зараз не відповідає. Спробуйте ще раз за хвилину.');
  }
}

// Увесь текст разом (для тестів).
export async function answer(text) {
  const { text: main, followUp } = await reply(text);
  const extra = followUp ? await followUp() : '';
  return extra ? `${main}\n\n${extra}` : main;
}

async function handle(chatId, text) {
  await telegram('sendChatAction', { chat_id: chatId, action: 'typing' });
  const { text: main, followUp } = await reply(text);
  await say(chatId, main);
  if (!followUp) return;
  // Прогноз уже в чаті; поки ШІ пише побажання, показуємо «друкує…».
  await telegram('sendChatAction', { chat_id: chatId, action: 'typing' });
  const extra = await followUp();
  if (extra) await say(chatId, extra);
}

export async function POST(request) {
  if (!secretOk(request)) return new Response('forbidden', { status: 403 });

  let update;
  try {
    update = await request.json();
  } catch {
    return new Response('ok'); // Telegram не має повторювати зіпсований запит
  }

  const chatId = update.message?.chat?.id;
  // Telegram одразу отримує «ok», а робота триває у фоні:
  // інакше, чекаючи на повільний ШІ, Telegram міг би надіслати те саме повідомлення вдруге.
  if (chatId) waitUntil(handle(chatId, update.message.text).catch((e) => console.error('Handle error:', e.message)));
  return new Response('ok');
}
