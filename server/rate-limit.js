import { checkRateLimit } from '@vercel/firewall';

const RULE_ID = 'order';
const LIMIT = 5;
const WINDOW_MS = 10 * 60 * 1000;
const hits = new Map();

// Запасний лічильник у пам'яті. Він окремий у кожного екземпляра функції,
// тому надійний ліміт дає лише правило у Vercel Firewall (див. README).
export function localLimit(ip, now = Date.now()) {
  for (const [key, entry] of hits) if (entry.until <= now) hits.delete(key);
  const entry = hits.get(ip) ?? { count: 0, until: now + WINDOW_MS };
  entry.count += 1;
  hits.set(ip, entry);
  return entry.count > LIMIT;
}

export async function isRateLimited(request) {
  const ip = request.headers.get('x-real-ip') || 'unknown';
  if (localLimit(ip)) return true;
  try {
    const { rateLimited, error } = await checkRateLimit(RULE_ID, { request, timeout: 1500 });
    if (error === 'not-found') console.warn(`Firewall rule "${RULE_ID}" is not set up`);
    return rateLimited;
  } catch (error) {
    console.error('Rate limit check failed:', error.name);
    return false;
  }
}
