// Pure logic shared by the app and tests. No DOM, no network.

export const FLOORS = ['지상', '지하 1층'];

const CODE_RE = /^[A-Za-z0-9]{24}$/;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

const clean = (s) => (typeof s === 'string' ? s.trim() : '');

export const CHARGE_LABEL = '⚡ 집 충전 자리';

/**
 * "103동 · 지하 1층 · B-17 기둥" (empty parts left out),
 * "⚡ 집 충전 자리" for an EV on its home charger, "📍 <typed place>" for anywhere else.
 */
export function formatLocation(entry = {}) {
  if (entry.place === 'charge') return CHARGE_LABEL;
  if (entry.place === 'other') {
    const t = clean(entry.placeText);
    return t ? `📍 ${t}` : '';
  }
  const parts = [];
  const dong = clean(entry.dong);
  const floor = clean(entry.floor);
  const pillar = clean(entry.pillar);
  if (dong) parts.push(dong);
  if (floor) parts.push(floor);
  if (pillar) parts.push(`${pillar} 기둥`);
  return parts.join(' · ');
}

function clock(d) {
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const ampm = h < 12 ? '오전' : '오후';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${ampm} ${h12}:${m}`;
}

const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** "방금", "5분 전", "3시간 전", "어제 오후 7:12", "12월 3일 오전 9:05" */
export function relativeTime(ts, now = Date.now()) {
  const diff = now - ts;
  if (diff < 60e3) return '방금';
  if (diff < 3600e3) return `${Math.floor(diff / 60e3)}분 전`;
  const d = new Date(ts);
  const n = new Date(now);
  if (dayKey(d) === dayKey(n)) return `${Math.floor(diff / 3600e3)}시간 전`;
  const y = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1);
  if (dayKey(d) === dayKey(y)) return `어제 ${clock(d)}`;
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${clock(d)}`;
}

/** Remember a 동 for quick buttons: "103" → "103동", most recent first, max 6. */
export function normalizeDong(dong) {
  const v = clean(dong);
  return /^\d+$/.test(v) ? `${v}동` : v;
}

export function rememberDong(list, dong) {
  const v = normalizeDong(dong);
  if (!v) return list;
  return [v, ...list.filter((x) => x !== v)].slice(0, 6);
}

/** Remember a typed place for quick buttons: most recent first, max 6. */
export function rememberPlace(list, place) {
  const v = clean(place);
  if (!v) return list;
  return [v, ...list.filter((x) => x !== v)].slice(0, 6);
}

/** A record older than this asks "still parked there?". */
export const STALE_MS = 48 * 3600e3;

/** Identifies one car's current record; a new record gives a new key. */
export const staleKey = (car) => (car?.latest ? `${car.id}:${car.latest.ts}` : null);

/** Cars whose latest record is over two days old, minus the ones kept ("그대로 두기"). */
export function staleCars(cars, now, keptKeys = []) {
  const kept = new Set(keptKeys);
  return cars.filter((c) => c.latest && now - c.latest.ts > STALE_MS && !kept.has(staleKey(c)));
}

export function latestOf(entries) {
  let best = null;
  for (const e of entries) if (!best || e.ts > best.ts) best = e;
  return best;
}

export function newHouseholdCode(rand = (a) => globalThis.crypto.getRandomValues(a)) {
  const bytes = rand(new Uint8Array(24));
  let s = '';
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return s;
}

export const isHouseholdCode = (c) => typeof c === 'string' && CODE_RE.test(c);

/** Household code from "#h=<code>" wins over the stored one. */
export function readHousehold(hash, stored) {
  const m = /(?:^#|&)h=([^&]+)/.exec(hash || '');
  if (m && isHouseholdCode(m[1])) return m[1];
  return isHouseholdCode(stored) ? stored : null;
}

/** "남편" → "남편이", "아내" → "아내가" (non-Hangul endings get 이). */
export function subjectJosa(name) {
  const n = clean(name);
  if (!n) return '누군가';
  const c = n.charCodeAt(n.length - 1);
  const hangul = c >= 0xac00 && c <= 0xd7a3;
  return n + (hangul && (c - 0xac00) % 28 === 0 ? '가' : '이');
}

/** Household code from a pasted link ("...#h=<code>") or a bare 24-char code. */
export function householdFromText(text) {
  const t = clean(text);
  const m = /[#&]h=([A-Za-z0-9]+)/.exec(t);
  if (m) return isHouseholdCode(m[1]) ? m[1] : null;
  return isHouseholdCode(t) ? t : null;
}
