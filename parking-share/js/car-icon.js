// Side-view car pictures: 4 shapes × 8 real car colors, as inline SVG.

export const CAR_SHAPES = [
  { id: 'sedan', label: '세단' },
  { id: 'suv', label: 'SUV' },
  { id: 'mini', label: '경차' },
  { id: 'van', label: '승합' },
];

export const CAR_COLORS = [
  { id: 'white', label: '흰색', hex: '#f4f5f7' },
  { id: 'black', label: '검정', hex: '#1f2328' },
  { id: 'silver', label: '은색', hex: '#c3c9d0' },
  { id: 'gray', label: '회색', hex: '#767d87' },
  { id: 'red', label: '빨강', hex: '#d63b3b' },
  { id: 'blue', label: '파랑', hex: '#2f6fde' },
  { id: 'navy', label: '남색', hex: '#26365f' },
  { id: 'beige', label: '베이지', hex: '#d8c6a3' },
];

export const DEFAULT_ICON = { shape: 'sedan', color: 'white' };

const SHAPE_IDS = new Set(CAR_SHAPES.map((s) => s.id));
const COLOR_BY_ID = new Map(CAR_COLORS.map((c) => [c.id, c]));

export function normalizeIcon(icon) {
  const shape = SHAPE_IDS.has(icon?.shape) ? icon.shape : DEFAULT_ICON.shape;
  const color = COLOR_BY_ID.has(icon?.color) ? icon.color : DEFAULT_ICON.color;
  return { shape, color };
}

const GLASS = '#bcd6f2';
const TIRE = '#23272e';
const HUB = '#aeb4bc';

// viewBox 0 0 64 40, wheels at y=31.
const SHAPES = {
  sedan: {
    body: 'M4 30 V22 Q4 18 9 18 H16 L23 9.5 Q24.5 8 27 8 H41 Q43.5 8 45 9.5 L51 18 H56 Q60 18 60 22 V30 Z',
    glass: ['M18.5 18 L24.5 11 H31 V18 Z', 'M33 18 V11 H41.5 L46.5 18 Z'],
    wheels: [17, 47],
  },
  suv: {
    body: 'M4 30 V18 Q4 15 7 15 H12 L15.5 7 Q16.5 5 19 5 H48 Q50.5 5 51.5 7 L55 15 H57 Q60 15 60 18 V30 Z',
    glass: ['M14.5 15 L17.5 8 H29 V15 Z', 'M31 15 V8 H43 V15 Z', 'M45 15 V8 H49.5 L52 15 Z'],
    wheels: [16, 48],
  },
  mini: {
    body: 'M9 30 V21 Q9 17.5 13 17 L17 16.5 L21 8 Q22 6 24.5 6 H44 Q47 6 48 8.5 L52 17 Q55 18 55 21 V30 Z',
    glass: ['M19.5 16.5 L23.5 8.5 H33 V16.5 Z', 'M35 16.5 V8.5 H44.5 L48.5 16.5 Z'],
    wheels: [19, 45],
  },
  van: {
    body: 'M4 30 V9 Q4 5 8 5 H45 Q47.5 5 49 7 L58 17 Q60 19 60 22 V30 Z',
    glass: ['M8 9 H20 V17 H8 Z', 'M22 9 H34 V17 H22 Z', 'M36 9 H45 L52 17 H36 Z'],
    wheels: [15, 49],
  },
};

/** Inline SVG markup for a car icon. Only known shape/color ids ever reach the markup. */
export function carSvg(icon, size = 44) {
  const { shape, color } = normalizeIcon(icon);
  const s = SHAPES[shape];
  const hex = COLOR_BY_ID.get(color).hex;
  const stroke = '#8a9099'; // mid-gray: visible on both light and dark cards
  const h = Math.round((size * 40) / 64);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40" width="${size}" height="${h}" data-shape="${shape}" aria-hidden="true">`
    + `<path d="${s.body}" fill="${hex}" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round"/>`
    + s.glass.map((d) => `<path d="${d}" fill="${GLASS}"/>`).join('')
    + s.wheels.map((x) => `<circle cx="${x}" cy="31" r="5.5" fill="${TIRE}"/><circle cx="${x}" cy="31" r="2.2" fill="${HUB}"/>`).join('')
    + '</svg>';
}
