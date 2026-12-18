import { handleCallback } from '@vercel/queue';
import { retryDelay, sendToTelegram } from '../../server/telegram.js';

// Викликає лише черга Vercel: публічної адреси ця функція не має (див. vercel.json).
export const POST = handleCallback((order) => sendToTelegram(order), {
  retry: (error, { deliveryCount }) => {
    const afterSeconds = retryDelay(error, deliveryCount);
    console.error(`Telegram error ${error.message}. Attempt ${deliveryCount}, next in ${afterSeconds}s`);
    return { afterSeconds };
  },
});
