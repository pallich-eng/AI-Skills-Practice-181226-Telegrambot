import { createHash } from 'node:crypto';

const WINDOW_MS = 10 * 60 * 1000;

// Однакове замовлення з тими самими контактами протягом 10-хвилинного вікна
// отримує той самий ключ, і черга відкидає повтор.
export function orderKey({ name, phone, email, details }, now = Date.now()) {
  const same = [
    name.toLowerCase(),
    phone.replace(/\D/g, ''),
    email.toLowerCase(),
    details.toLowerCase().replace(/\s+/g, ' '),
    Math.floor(now / WINDOW_MS),
  ];
  return createHash('sha256').update(JSON.stringify(same)).digest('hex');
}
