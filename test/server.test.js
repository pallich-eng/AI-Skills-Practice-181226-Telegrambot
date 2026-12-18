import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { orderKey } from '../server/dedupe.js';
import { localLimit } from '../server/rate-limit.js';
import { formatOrder, retryDelay, sendToTelegram } from '../server/telegram.js';
import { clean, validate } from '../shared/validate.js';

const order = { name: 'Олег', phone: '+380 67 123 45 67', email: '', details: '2 чебуреки' };
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

test('потрібен телефон або пошта', () => {
  assert.deepEqual(validate(order), {});
  assert.deepEqual(validate({ ...order, phone: '', email: 'a@b.co' }), {});
  assert.ok(validate({ ...order, phone: '' }).phone);
  assert.ok(validate({ ...order, phone: '123' }).phone);
  assert.ok(validate({ ...order, email: 'abc@' }).email);
  assert.ok(validate(clean(null)).name);
});

test('повторна заявка має той самий ключ, інша або пізніша має новий', () => {
  const now = 1_800_000_000_000;
  const key = orderKey(order, now);
  assert.equal(orderKey({ ...order, name: 'ОЛЕГ', phone: '+380671234567' }, now + 1000), key);
  assert.notEqual(orderKey({ ...order, details: '3 чебуреки' }, now), key);
  assert.notEqual(orderKey(order, now + 11 * 60 * 1000), key);
});

test('шостий запит з однієї IP за 10 хвилин блокується', () => {
  const results = Array.from({ length: 6 }, () => localLimit('1.1.1.1', 0));
  assert.deepEqual(results, [false, false, false, false, false, true]);
  assert.equal(localLimit('2.2.2.2', 0), false);
  assert.equal(localLimit('1.1.1.1', 11 * 60 * 1000), false);
});

test('429 від Telegram: чекаємо стільки, скільки він просить', async () => {
  globalThis.fetch = async () =>
    Response.json({ description: 'Too Many Requests', parameters: { retry_after: 77 } }, { status: 429 });
  const error = await sendToTelegram({ ...order, number: 'A1', createdAt: 0 }).catch((e) => e);
  assert.equal(error.retryAfter, 77);
  assert.equal(retryDelay(error, 1), 78);
});

test('пауза між спробами зростає до години', () => {
  assert.deepEqual([1, 2, 3, 10, 50].map((n) => retryDelay(new Error(), n)), [10, 20, 40, 3600, 3600]);
});

test('повідомлення містить усі дані', () => {
  const text = formatOrder({ ...order, number: 'A1B2C3', createdAt: '2026-12-18T17:00:00Z' });
  for (const part of ['A1B2C3', '19:00', 'Олег', '+380 67 123 45 67', 'не вказано', '2 чебуреки']) {
    assert.ok(text.includes(part), part);
  }
});
