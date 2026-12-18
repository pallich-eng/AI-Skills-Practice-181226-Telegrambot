// Погода з Open-Meteo: безкоштовно, без ключа API.
// Геокодинг: https://open-meteo.com/en/docs/geocoding-api
// Прогноз:   https://open-meteo.com/en/docs

export const PRESET_CITIES = [
  { button: 'Одеса', name: 'Одеса', country: 'Україна', latitude: 46.4825, longitude: 30.7233, aliases: ['odesa', 'odessa', 'одесса'] },
  { button: 'Дніпро', name: 'Дніпро', country: 'Україна', latitude: 48.4647, longitude: 35.0462, aliases: ['dnipro', 'днепр'] },
  { button: 'Київ', name: 'Київ', country: 'Україна', latitude: 50.4501, longitude: 30.5234, aliases: ['kyiv', 'kiev', 'киев'] },
  { button: 'Ужгород', name: 'Ужгород', country: 'Україна', latitude: 48.6208, longitude: 22.2879, aliases: ['uzhhorod', 'uzhgorod'] },
  { button: 'Харків', name: 'Харків', country: 'Україна', latitude: 49.9935, longitude: 36.2304, aliases: ['kharkiv', 'kharkov', 'харьков'] },
];

const norm = (text) => text.trim().toLowerCase().replace(/[’`ʼ]/g, "'");

export function findPreset(text) {
  const q = norm(text);
  return PRESET_CITIES.find((c) => norm(c.name) === q || c.aliases.includes(q)) ?? null;
}

export class WeatherError extends Error {
  constructor(message) {
    super(message);
    this.name = 'WeatherError';
  }
}

async function getJson(url) {
  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  } catch (error) {
    throw new WeatherError(`network: ${error.name}`);
  }
  if (!response.ok) throw new WeatherError(`HTTP ${response.status}`);
  return response.json();
}

// Повертає місто або null, якщо нічого не знайдено.
export async function geocode(query) {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.search = new URLSearchParams({ name: query.trim(), count: '1', language: 'uk', format: 'json' });
  const data = await getJson(url);
  const place = data.results?.[0];
  if (!place) return null;
  return {
    name: place.name,
    country: place.country ?? '',
    region: place.admin1 ?? '',
    latitude: place.latitude,
    longitude: place.longitude,
  };
}

export async function getForecast({ latitude, longitude }) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,pressure_msl,is_day',
    hourly: 'temperature_2m,weather_code,precipitation_probability',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,sunrise,sunset',
    wind_speed_unit: 'ms',
    timezone: 'auto',
    forecast_days: '2',
  });
  return getJson(url);
}

// Коди погоди WMO → опис і значок.
const WMO = {
  0: ['Ясно', '☀️', '🌙'],
  1: ['Переважно ясно', '🌤', '🌙'],
  2: ['Мінлива хмарність', '⛅', '☁️'],
  3: ['Хмарно', '☁️'],
  45: ['Туман', '🌫'],
  48: ['Туман з памороззю', '🌫'],
  51: ['Слабка мряка', '🌦'],
  53: ['Мряка', '🌦'],
  55: ['Сильна мряка', '🌧'],
  56: ['Крижана мряка', '🌧'],
  57: ['Сильна крижана мряка', '🌧'],
  61: ['Невеликий дощ', '🌦'],
  63: ['Дощ', '🌧'],
  65: ['Злива', '🌧'],
  66: ['Крижаний дощ', '🌧'],
  67: ['Сильний крижаний дощ', '🌧'],
  71: ['Невеликий сніг', '🌨'],
  73: ['Сніг', '🌨'],
  75: ['Сильний снігопад', '❄️'],
  77: ['Снігова крупа', '🌨'],
  80: ['Короткочасний дощ', '🌦'],
  81: ['Зливи', '🌧'],
  82: ['Сильні зливи', '⛈'],
  85: ['Короткочасний сніг', '🌨'],
  86: ['Сильний снігопад', '❄️'],
  95: ['Гроза', '⛈'],
  96: ['Гроза з градом', '⛈'],
  99: ['Сильна гроза з градом', '⛈'],
};

export function describe(code, isDay = true) {
  const [text, day, night] = WMO[code] ?? ['Невідомо', '🌡'];
  return { text, icon: isDay ? day : night ?? day };
}

const DIRECTIONS = ['пн', 'пн-сх', 'сх', 'пд-сх', 'пд', 'пд-зх', 'зх', 'пн-зх'];
export const windDirection = (deg) => DIRECTIONS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

const temp = (t) => {
  const r = Math.round(t);
  return `${r > 0 ? '+' : ''}${r}°`;
};
const time = (iso) => iso.slice(11, 16);
export const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const DAY_PARTS = [
  ['Ніч', '03:00'],
  ['Ранок', '09:00'],
  ['День', '15:00'],
  ['Вечір', '21:00'],
];

function formatDate(isoDate) {
  return new Intl.DateTimeFormat('uk-UA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(new Date(`${isoDate}T12:00:00Z`));
}

export function formatForecast(city, data) {
  const { current: c, daily: d, hourly: h } = data;
  const now = describe(c.weather_code, c.is_day === 1);
  const place = [city.name, city.region !== city.name ? city.region : '', city.country].filter(Boolean).join(', ');

  const lines = [
    `📍 <b>${escapeHtml(place)}</b>`,
    '',
    `<b>Зараз</b> (${time(c.time)} місцевого часу)`,
    `${now.icon} ${now.text}, <b>${temp(c.temperature_2m)}</b> (відчувається як ${temp(c.apparent_temperature)})`,
    `💨 Вітер ${windDirection(c.wind_direction_10m)}, ${Math.round(c.wind_speed_10m)} м/с`,
    `💧 Вологість ${c.relative_humidity_2m}%  ·  🧭 Тиск ${Math.round(c.pressure_msl * 0.750062)} мм рт. ст.`,
    `🌡 Сьогодні: від ${temp(d.temperature_2m_min[0])} до ${temp(d.temperature_2m_max[0])}`,
    '',
  ];

  const tomorrow = d.time[1];
  const t = describe(d.weather_code[1]);
  lines.push(
    `<b>Завтра</b>, ${formatDate(tomorrow)}`,
    `${t.icon} ${t.text}, від ${temp(d.temperature_2m_min[1])} до ${temp(d.temperature_2m_max[1])}`,
  );

  for (const [label, hour] of DAY_PARTS) {
    const i = h.time.indexOf(`${tomorrow}T${hour}`);
    if (i === -1) continue;
    const p = describe(h.weather_code[i], label === 'Ранок' || label === 'День');
    const rain = h.precipitation_probability?.[i];
    lines.push(`   ${label}: ${p.icon} ${temp(h.temperature_2m[i])}${rain ? `  ☔ ${rain}%` : ''}`);
  }

  const rainMax = d.precipitation_probability_max?.[1];
  const rainSum = d.precipitation_sum?.[1];
  lines.push(
    `☔ Ймовірність опадів ${rainMax ?? 0}%${rainSum ? `, ${rainSum} мм` : ''}`,
    `💨 Вітер до ${Math.round(d.wind_speed_10m_max[1])} м/с`,
    `🌅 Схід ${time(d.sunrise[1])}  ·  🌇 Захід ${time(d.sunset[1])}`,
  );

  return lines.join('\n');
}
