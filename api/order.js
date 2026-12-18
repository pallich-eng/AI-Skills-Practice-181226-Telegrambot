import { clean, validate } from '../validate.js';

export async function POST(request) {
  let data;
  try {
    data = clean(await request.json());
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const errors = validate(data);
  if (Object.keys(errors).length) {
    return Response.json({ errors }, { status: 400 });
  }

  const { TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID } = process.env;
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
    console.error('TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is not set');
    return Response.json({ error: 'Not configured' }, { status: 500 });
  }

  const text = [
    'Нове замовлення',
    '',
    `Ім'я: ${data.name}`,
    `Телефон: ${data.phone || 'не вказано'}`,
    `Пошта: ${data.email || 'не вказано'}`,
    '',
    data.details,
  ].join('\n');

  try {
    const response = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      console.error('Telegram error:', response.status, await response.text());
      return Response.json({ error: 'Telegram error' }, { status: 502 });
    }
  } catch (error) {
    console.error('Telegram request failed:', error.name);
    return Response.json({ error: 'Telegram unavailable' }, { status: 502 });
  }

  return Response.json({ ok: true });
}
