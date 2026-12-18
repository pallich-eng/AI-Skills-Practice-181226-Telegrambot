export class TelegramError extends Error {
  constructor(message, retryAfter) {
    super(message);
    this.name = 'TelegramError';
    this.retryAfter = retryAfter; // секунди, приходить разом із 429
  }
}

export function telegramConfigured() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
}

export function formatOrder(order) {
  const time = new Intl.DateTimeFormat('uk-UA', {
    timeZone: 'Europe/Kyiv',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(order.createdAt));

  return [
    `Нове замовлення №${order.number}`,
    `Отримано: ${time}`,
    '',
    `Ім'я: ${order.name}`,
    `Телефон: ${order.phone || 'не вказано'}`,
    `Пошта: ${order.email || 'не вказано'}`,
    '',
    order.details,
  ].join('\n');
}

export async function sendToTelegram(order) {
  let response;
  try {
    response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: formatOrder(order) }),
      signal: AbortSignal.timeout(8000),
    });
  } catch (error) {
    // Лише назва помилки: її текст міг би містити адресу з токеном.
    throw new TelegramError(`network: ${error.name}`);
  }
  if (response.ok) return;

  const body = await response.json().catch(() => ({}));
  throw new TelegramError(`${response.status}: ${body.description || 'no description'}`, body.parameters?.retry_after);
}

// Пауза перед наступною спробою: 10 с, 20 с, 40 с… до 1 години.
// Якщо Telegram відповів 429, чекаємо не менше, ніж він просить.
export function retryDelay(error, attempt) {
  const backoff = Math.min(3600, 10 * 2 ** Math.min(attempt - 1, 9));
  const asked = Number(error?.retryAfter) || 0;
  return Math.max(backoff, asked ? asked + 1 : 0);
}
