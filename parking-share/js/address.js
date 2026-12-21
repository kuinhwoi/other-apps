// Turns a GPS spot into a short Korean road address ("죽전동 포은대로 536")
// using OpenStreetMap's free address service. The nearest shop name is left
// out on purpose: at a mall it is often a restaurant next door, not the mall.

const MAX_LEN = 40; // same as the 장소 box

export function formatAddress(data) {
  const a = data?.address;
  if (!a) return '';
  const dong = a.quarter || a.suburb || a.neighbourhood || a.village || '';
  let text;
  if (a.road) {
    text = [dong, a.road, a.house_number].filter(Boolean).join(' ');
  } else {
    text = [a.borough || a.city_district || a.town || a.city || '', dong].filter(Boolean).join(' ');
  }
  return text.slice(0, MAX_LEN).trim();
}

export async function reverseGeocode(lat, lng, fetchFn = globalThis.fetch, timeoutMs = 8000) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=ko&lat=${lat}&lon=${lng}`;
  try {
    const res = await fetchFn(url, { signal: AbortSignal.timeout?.(timeoutMs) });
    if (!res.ok) return '';
    return formatAddress(await res.json());
  } catch {
    return '';
  }
}
