import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAR_SHAPES, CAR_COLORS, DEFAULT_ICON, normalizeIcon, carSvg } from '../js/car-icon.js';

test('4 shapes and 8 real car colors', () => {
  assert.deepEqual(CAR_SHAPES.map((s) => s.label), ['세단', 'SUV', '경차', '승합']);
  assert.deepEqual(CAR_COLORS.map((c) => c.label), ['흰색', '검정', '은색', '회색', '빨강', '파랑', '남색', '베이지']);
});

test('normalizeIcon falls back to the default for missing or unknown values', () => {
  assert.deepEqual(normalizeIcon(undefined), DEFAULT_ICON);
  assert.deepEqual(normalizeIcon({ shape: 'boat', color: 'pink' }), DEFAULT_ICON);
  assert.deepEqual(normalizeIcon({ shape: 'suv', color: 'red' }), { shape: 'suv', color: 'red' });
  assert.deepEqual(normalizeIcon({ shape: 'van' }), { shape: 'van', color: DEFAULT_ICON.color });
});

test('carSvg paints the body in the chosen color', () => {
  const red = CAR_COLORS.find((c) => c.id === 'red').hex;
  const svg = carSvg({ shape: 'suv', color: 'red' });
  assert.match(svg, /^<svg /);
  assert.ok(svg.includes(`fill="${red}"`));
  assert.ok(svg.includes('data-shape="suv"'));
});

test('each shape draws a different outline', () => {
  const bodies = CAR_SHAPES.map((s) => carSvg({ shape: s.id, color: 'blue' }));
  assert.equal(new Set(bodies).size, 4);
});

test('white car gets a visible outline', () => {
  assert.match(carSvg({ shape: 'sedan', color: 'white' }), /stroke="#8a9099"/);
});

test('carSvg escapes nothing user-controlled: unknown values never reach the markup', () => {
  const svg = carSvg({ shape: '"><script>', color: '"><script>' });
  assert.ok(!svg.includes('<script>'));
});

test('dark cars also get a visible outline (dark-mode cards)', () => {
  for (const color of ['black', 'navy', 'gray']) {
    assert.match(carSvg({ shape: 'suv', color }), /stroke="#8a9099"/, color);
  }
});
