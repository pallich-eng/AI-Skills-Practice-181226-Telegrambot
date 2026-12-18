// Унікальний текст до прогнозу від ШІ: порада щодо погоди, побажання з компліментом, передбачення.
// Працює з будь-яким OpenAI-сумісним API. За замовчуванням — Google Gemini (є безкоштовний рівень).
//   AI_API_KEY   — ключ (для Gemini: https://aistudio.google.com/apikey)
//   AI_BASE_URL  — необов'язково, за замовчуванням Gemini; Kilo: https://api.kilo.ai/api/gateway
//   AI_MODEL     — необов'язково: для Kilo за замовчуванням kilo-auto/free, інакше gemini-3.8-flash

import { describe, escapeHtml } from './weather.js';

const DEFAULT_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/';
const DEFAULT_MODEL = 'gemini-3.8-flash';

// Випадкова «тема», щоб навіть для того самого міста й погоди текст щоразу був інший.
const THEMES = [
  'кава', 'море', 'книги', 'музика', 'кіно', 'подорожі', 'спорт', 'родина', 'друзі', 'робота',
  'сміливість', 'спокій', 'нові знайомства', 'смачна їжа', 'зірки', 'весна в душі', 'гумор', 'мрії',
  'дрібні радощі', 'несподіванки', 'природа', 'тварини', 'творчість', 'вдячність',
];

export const aiConfigured = () => Boolean(process.env.AI_API_KEY);

// Короткий опис погоди для ШІ: лише те, що потрібно для поради.
export function weatherSummary(city, data) {
  const { current: c, daily: d } = data;
  return [
    `Місто: ${city.name}${city.country ? `, ${city.country}` : ''}.`,
    `Зараз: ${describe(c.weather_code, c.is_day === 1).text}, ${Math.round(c.temperature_2m)}°C, відчувається як ${Math.round(c.apparent_temperature)}°C, вітер ${Math.round(c.wind_speed_10m)} м/с, вологість ${c.relative_humidity_2m}%.`,
    `Сьогодні: від ${Math.round(d.temperature_2m_min[0])} до ${Math.round(d.temperature_2m_max[0])}°C, опади ${d.precipitation_probability_max?.[0] ?? 0}%.`,
    `Завтра: ${describe(d.weather_code[1]).text}, від ${Math.round(d.temperature_2m_min[1])} до ${Math.round(d.temperature_2m_max[1])}°C, опади ${d.precipitation_probability_max?.[1] ?? 0}%, вітер до ${Math.round(d.wind_speed_10m_max[1])} м/с.`,
    `Місцевий час: ${c.time.slice(11, 16)}.`,
  ].join('\n');
}

const SYSTEM = `Ти теплий, дотепний помічник у Telegram-боті погоди. Пишеш лише українською, звертаєшся на «ти».
Отримуєш прогноз і відповідаєш ТІЛЬКИ JSON-об'єктом з трьома рядками:
{"advice": "...", "wish": "...", "prediction": "..."}
- advice: практична порада саме під цю погоду (що вдягти, чи брати парасольку, чи краще посидіти вдома, чи гарно для прогулянки). 1–2 речення, конкретно до цифр прогнозу.
- wish: побажання гарного дня з щирим компліментом. 1–2 речення.
- prediction: жартівливе, але добре передбачення на день, як у печиві з передбаченням. 1 речення.
Без емодзі, без лапок навколо фраз, без повторення самого прогнозу. Кожного разу пиши по-новому.`;

export async function generateExtras(city, data, { random = Math.random } = {}) {
  if (!aiConfigured()) return null;

  const base = (process.env.AI_BASE_URL || DEFAULT_BASE_URL).replace(/\/?$/, '/');
  const theme = THEMES[Math.floor(random() * THEMES.length)];
  const body = {
    // Модель не задана: для Kilo — автовибір безкоштовної моделі, інакше Gemini.
    model: process.env.AI_MODEL || (base.includes('kilo.ai') ? 'kilo-auto/free' : DEFAULT_MODEL),
    temperature: 1.1,
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: `${weatherSummary(city, data)}\nТема для натхнення в побажанні й передбаченні: ${theme}.` },
    ],
  };
  // Ці параметри точно розуміє Gemini; інші сервіси (Kilo, OpenRouter) і безкоштовні моделі
  // можуть їх відхилити, тому там покладаємося на інструкцію «відповідай JSON».
  if (base.includes('googleapis.com')) {
    body.response_format = { type: 'json_object' };
    body.reasoning_effort = 'low'; // Gemini 3 «думає» перед відповіддю; low — швидше
  } else {
    // Kilo / OpenRouter: просимо думати якомога менше, бо безкоштовні моделі й так повільні.
    // Сервіси, що не знають цього поля, його ігнорують.
    // Ліміт із запасом: модель, що «думає», витрачає на це частину токенів.
    body.reasoning = { effort: 'low', exclude: true };
    body.max_tokens = 4000;
  }

  const started = Date.now();
  const response = await fetch(`${base}chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.AI_API_KEY}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(Number(process.env.AI_TIMEOUT_MS) || 55000),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`AI HTTP ${response.status}: ${err.error?.message || err[0]?.error?.message || 'no details'}`);
  }
  const json = await response.json();
  const choice = json.choices?.[0];
  const content = choice?.message?.content;
  const text = String(content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  // Модель не дала JSON, але написала текст — показуємо його як є, ніж нічого.
  const extras = parseExtras(text) ?? (text && !text.startsWith('{') ? { advice: '', wish: text.slice(0, 900), prediction: '' } : null);
  const info = `model=${json.model ?? body.model}, ${Date.now() - started} ms, finish=${choice?.finish_reason ?? '?'}`;
  if (!extras) {
    // Без цього запису «порожня» відповідь ШІ не видна в логах Vercel.
    throw new Error(`AI returned no usable text (${info}): ${JSON.stringify(content ?? json.error ?? null).slice(0, 300)}`);
  }
  console.log(`AI ok (${info})`);
  return extras;
}

// Модель інколи обгортає JSON у ```json ... ```, тому дістаємо перший {...}.
export function parseExtras(content) {
  const match = String(content ?? '').match(/\{[\s\S]*\}/);
  if (!match) return null;
  let data;
  try {
    data = JSON.parse(match[0]);
  } catch {
    return null;
  }
  const pick = (v) => (typeof v === 'string' ? v.trim().slice(0, 400) : '');
  const extras = { advice: pick(data.advice), wish: pick(data.wish), prediction: pick(data.prediction) };
  return extras.advice || extras.wish || extras.prediction ? extras : null;
}

export function formatExtras(extras) {
  if (!extras) return '';
  const lines = [''];
  if (extras.advice) lines.push(`🧣 <b>Порада:</b> ${escapeHtml(extras.advice)}`);
  if (extras.wish) lines.push(`💛 ${escapeHtml(extras.wish)}`);
  if (extras.prediction) lines.push(`🔮 <b>Передбачення:</b> ${escapeHtml(extras.prediction)}`);
  return lines.join('\n');
}
