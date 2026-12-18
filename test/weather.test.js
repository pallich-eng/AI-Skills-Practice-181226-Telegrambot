import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { answer, KEYBOARD, MY_CITY } from '../api/telegram-webhook.js';
import { describe, findPreset, formatForecast, windDirection } from '../server/weather.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const hours = (day) => Array.from({ length: 24 }, (_, i) => `${day}T${String(i).padStart(2, '0')}:00`);
const forecast = {
  current: {
    time: '2026-12-18T21:45', temperature_2m: -2.4, apparent_temperature: -6.1, relative_humidity_2m: 81,
    weather_code: 71, wind_speed_10m: 4.6, wind_direction_10m: 315, pressure_msl: 1018, is_day: 0,
  },
  hourly: {
    time: [...hours('2026-12-18'), ...hours('2026-12-19')],
    temperature_2m: Array.from({ length: 48 }, (_, i) => i - 30),
    weather_code: Array(48).fill(3),
    precipitation_probability: Array(48).fill(40),
  },
  daily: {
    time: ['2026-12-18', '2026-12-19'],
    weather_code: [71, 63],
    temperature_2m_min: [-4, -1],
    temperature_2m_max: [0, 3.6],
    precipitation_probability_max: [80, 65],
    precipitation_sum: [2.1, 4.3],
    wind_speed_10m_max: [6, 8.4],
    sunrise: ['2026-12-18T07:50', '2026-12-19T07:51'],
    sunset: ['2026-12-18T16:00', '2026-12-19T16:01'],
  },
};

test('шість кнопок: п’ять міст і «Моє місто»', () => {
  const buttons = KEYBOARD.keyboard.flat().map((b) => b.text);
  assert.deepEqual(buttons, ['Одеса', 'Дніпро', 'Київ', 'Ужгород', 'Харків', MY_CITY]);
});

test('міста з кнопок і англійські назви знаходяться без запиту', () => {
  assert.equal(findPreset('Київ').name, 'Київ');
  assert.equal(findPreset(' kyiv ').name, 'Київ');
  assert.equal(findPreset('Odessa').name, 'Одеса');
  assert.equal(findPreset('Львів'), null);
});

test('опис погоди, вітер', () => {
  assert.equal(describe(0, false).icon, '🌙');
  assert.equal(describe(95).text, 'Гроза');
  assert.equal(windDirection(0), 'пн');
  assert.equal(windDirection(315), 'пн-зх');
  assert.equal(windDirection(359), 'пн');
});

test('прогноз містить «зараз» і «завтра» з частинами дня', () => {
  const text = formatForecast({ name: 'Київ', country: 'Україна' }, forecast);
  for (const part of ['Київ, Україна', 'Зараз', '-2°', 'відчувається як -6°', 'пн-зх, 5 м/с', 'Завтра', 'від -1° до +4°',
    'Ніч:', 'Ранок:', 'День:', 'Вечір:', '65%', '4.3 мм', '07:51', '16:01']) {
    assert.ok(text.includes(part), part);
  }
});

test('/start і «Моє місто» відповідають без запитів до погоди', async () => {
  globalThis.fetch = async () => { throw new Error('не мав викликатися'); };
  assert.match(await answer('/start'), /Привіт/);
  assert.match(await answer(MY_CITY), /Напишіть назву міста/);
  for (const hi of ['Hello', 'hi!', 'Привіт', 'привет', 'Bună ziua']) assert.match(await answer(hi), /Привіт/, hi);
});

test('довільне місто: геокодинг, потім прогноз', async () => {
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    if (String(url).includes('geocoding')) {
      return Response.json({ results: [{ name: 'Бухарест', country: 'Румунія', admin1: 'Бухарест', latitude: 44.43, longitude: 26.1 }] });
    }
    return Response.json(forecast);
  };
  const text = await answer('Bucharest');
  assert.ok(text.includes('Бухарест, Румунія'));
  assert.ok(!text.includes('Бухарест, Бухарест'));
  assert.equal(urls.length, 2);
  assert.ok(urls[1].includes('latitude=44.43'));
});

test('невідоме місто і збій сервісу', async () => {
  globalThis.fetch = async () => Response.json({});
  assert.match(await answer('Ааааббб'), /Не знайшов/);
  globalThis.fetch = async () => new Response('', { status: 500 });
  assert.match(await answer('Ааааббб'), /не відповідає/);
});

test('ШІ: порада, побажання й передбачення додаються до прогнозу', async () => {
  const { parseExtras, formatExtras } = await import('../server/ai.js');
  assert.deepEqual(parseExtras('```json\n{"advice":"Вдягни шапку","wish":"Гарного дня!","prediction":"Тебе чекає кава"}\n```'),
    { advice: 'Вдягни шапку', wish: 'Гарного дня!', prediction: 'Тебе чекає кава' });
  assert.equal(parseExtras('не JSON'), null);
  assert.match(formatExtras({ advice: 'a<b', wish: '', prediction: 'c' }), /Порада:<\/b> a&lt;b\n🔮/);

  process.env.AI_API_KEY = 'test';
  let aiBody;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('chat/completions')) {
      aiBody = JSON.parse(init.body);
      return Response.json({ choices: [{ message: { content: '{"advice":"Вдягни шапку","wish":"Ти чудовий!","prediction":"Сьогодні пощастить"}' } }] });
    }
    return Response.json(forecast);
  };
  const text = await answer('Київ');
  delete process.env.AI_API_KEY;
  assert.equal(aiBody.model, 'gemini-3.8-flash');
  assert.ok(text.includes('Завтра') && text.includes('Вдягни шапку') && text.includes('Ти чудовий!') && text.includes('Сьогодні пощастить'));
  assert.ok(aiBody.messages[1].content.includes('Київ'));

  // ШІ впав — прогноз однаково приходить
  process.env.AI_API_KEY = 'test';
  globalThis.fetch = async (url) => (String(url).includes('chat/completions') ? new Response('', { status: 429 }) : Response.json(forecast));
  const fallback = await answer('Київ');
  delete process.env.AI_API_KEY;
  assert.ok(fallback.includes('Завтра') && !fallback.includes('Порада'));
});

test('Kilo: автомодель і короткі роздуми', async () => {
  const { generateExtras } = await import('../server/ai.js');
  process.env.AI_API_KEY = 'k';
  process.env.AI_BASE_URL = 'https://api.kilo.ai/api/gateway';
  let url, body;
  globalThis.fetch = async (u, init) => { url = String(u); body = JSON.parse(init.body); return Response.json({ choices: [{ message: { content: '{"advice":"a"}' } }] }); };
  const extras = await generateExtras({ name: 'Київ' }, forecast);
  delete process.env.AI_API_KEY; delete process.env.AI_BASE_URL;
  assert.equal(url, 'https://api.kilo.ai/api/gateway/chat/completions');
  assert.equal(body.model, 'kilo-auto/free');
  assert.equal(body.reasoning.effort, 'low');
  assert.equal(extras.advice, 'a');
});

test('ШІ: текст без JSON показуємо як є, порожня відповідь — помилка з поясненням', async () => {
  const { generateExtras } = await import('../server/ai.js');
  process.env.AI_API_KEY = 'k';
  globalThis.fetch = async () => Response.json({ choices: [{ message: { content: '<think>хм</think>Вдягни шапку і гарного дня!' } }] });
  assert.equal((await generateExtras({ name: 'Київ' }, forecast)).wish, 'Вдягни шапку і гарного дня!');
  globalThis.fetch = async () => Response.json({ model: 'm', choices: [{ finish_reason: 'length', message: { content: '' } }] });
  const error = await generateExtras({ name: 'Київ' }, forecast).catch((e) => e);
  delete process.env.AI_API_KEY;
  assert.match(error.message, /no usable text.*finish=length/);
});
