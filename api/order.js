import { checkBotId } from 'botid/server';
import { send } from '@vercel/queue';
import { clean, validate } from '../shared/validate.js';
import { orderKey } from '../server/dedupe.js';
import { isRateLimited } from '../server/rate-limit.js';
import { sendToTelegram, telegramConfigured } from '../server/telegram.js';

const reply = (status, body) => Response.json(body, { status });

async function isBot() {
  try {
    return (await checkBotId()).isBot;
  } catch (error) {
    // Якщо сама перевірка недоступна, краще прийняти замовлення, ніж втратити.
    console.error('BotID check failed:', error.name);
    return false;
  }
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return reply(400, { error: 'invalid_json' });
  }

  const order = clean(body);
  const errors = validate(order);
  if (Object.keys(errors).length) return reply(400, { error: 'validation', errors });

  // Приховане поле, яке люди не бачать. Ботові відповідаємо як зазвичай.
  if (body.website) return reply(202, { ok: true });

  if (await isRateLimited(request)) return reply(429, { error: 'rate_limited' });
  if (await isBot()) return reply(403, { error: 'bot' });

  if (!telegramConfigured()) {
    console.error('TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is not set');
    return reply(500, { error: 'not_configured' });
  }

  const key = orderKey(order);
  order.number = key.slice(0, 6).toUpperCase();
  order.createdAt = new Date().toISOString();

  try {
    await send('orders', order, { idempotencyKey: key, retentionSeconds: 7 * 24 * 60 * 60 });
  } catch (error) {
    console.error('Queue unavailable, sending directly:', error.name);
    try {
      await sendToTelegram(order);
    } catch (telegramError) {
      console.error('Telegram error', telegramError.message);
      return reply(502, { error: 'delivery_failed' });
    }
  }
  return reply(202, { ok: true, number: order.number });
}
