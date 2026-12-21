import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatAddress, reverseGeocode } from '../js/address.js';

// Real Nominatim answers (trimmed) for spots in 용인 and 서울.
const jukjeon = { name: '신사면옥', address: { amenity: '신사면옥', house_number: '536', road: '포은대로', quarter: '죽전동', borough: '신봉동', city: '용인시' } };
const jamsil = { name: '롯데월드 어드벤처', address: { road: '잠실로', suburb: '잠실3동', borough: '송파구', city: '서울특별시' } };

test('formatAddress gives 동 + road + number, not a nearby shop name', () => {
  assert.equal(formatAddress(jukjeon), '죽전동 포은대로 536');
});

test('formatAddress works without a house number', () => {
  assert.equal(formatAddress(jamsil), '잠실3동 잠실로');
});

test('formatAddress falls back to the area when there is no road', () => {
  assert.equal(formatAddress({ address: { neighbourhood: '정자동', borough: '분당구' } }), '분당구 정자동');
});

test('formatAddress returns empty for nothing useful', () => {
  assert.equal(formatAddress(null), '');
  assert.equal(formatAddress({ error: 'Unable to geocode' }), '');
});

test('formatAddress stays within the 40-letter box', () => {
  const long = { address: { quarter: '가'.repeat(30), road: '나'.repeat(30) } };
  assert.ok(formatAddress(long).length <= 40);
});

test('reverseGeocode asks in Korean for the given spot', async () => {
  let asked = '';
  const fetchFn = async (url) => { asked = url; return { ok: true, json: async () => jukjeon }; };
  assert.equal(await reverseGeocode(37.325, 127.108, fetchFn), '죽전동 포은대로 536');
  assert.match(asked, /lat=37\.325/);
  assert.match(asked, /lon=127\.108/);
  assert.match(asked, /accept-language=ko/);
});

test('reverseGeocode returns empty when offline or the service fails', async () => {
  assert.equal(await reverseGeocode(1, 2, async () => { throw new Error('offline'); }), '');
  assert.equal(await reverseGeocode(1, 2, async () => ({ ok: false, json: async () => ({}) })), '');
});
