import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FLOORS, formatLocation, rememberPlace, staleCars, staleKey, STALE_MS, relativeTime, rememberDong, latestOf,
  newHouseholdCode, readHousehold, subjectJosa, normalizeDong, householdFromText,
} from '../js/model.js';

test('FLOORS are exactly 지상 and 지하 1층', () => {
  assert.deepEqual(FLOORS, ['지상', '지하 1층']);
});

test('formatLocation joins 동 · 층 · 기둥', () => {
  assert.equal(formatLocation({ dong: '103동', floor: '지하 1층', pillar: 'B-17' }), '103동 · 지하 1층 · B-17 기둥');
  assert.equal(formatLocation({ floor: '지상' }), '지상');
  assert.equal(formatLocation({}), '');
  assert.equal(formatLocation({ dong: ' ', pillar: '  ' }), '');
});

test('relativeTime', () => {
  const now = new Date(2026, 11, 19, 10, 0).getTime();
  assert.equal(relativeTime(now - 30e3, now), '방금');
  assert.equal(relativeTime(now - 5 * 60e3, now), '5분 전');
  assert.equal(relativeTime(now - 3 * 3600e3, now), '3시간 전');
  assert.equal(relativeTime(new Date(2026, 11, 18, 19, 12).getTime(), now), '어제 오후 7:12');
  assert.equal(relativeTime(new Date(2026, 11, 3, 9, 5).getTime(), now), '12월 3일 오전 9:05');
  assert.equal(relativeTime(new Date(2026, 11, 18, 0, 30).getTime(), now), '어제 오전 12:30');
  assert.equal(relativeTime(now + 60e3, now), '방금'); // clock skew between phones
});

test('rememberDong normalizes, dedupes, most recent first, max 6', () => {
  assert.deepEqual(rememberDong(['101동', '103동'], '103'), ['103동', '101동']);
  assert.deepEqual(rememberDong([], ' 105동 '), ['105동']);
  const l = ['1동', '2동', '3동', '4동', '5동', '6동'];
  assert.equal(rememberDong(l, '7').length, 6);
  assert.equal(rememberDong(l, '7')[0], '7동');
  assert.equal(rememberDong(l, ''), l);
});

test('latestOf picks highest ts', () => {
  assert.equal(latestOf([{ ts: 1 }, { ts: 3 }, { ts: 2 }]).ts, 3);
  assert.equal(latestOf([]), null);
});

test('newHouseholdCode is 24 alphanumerics', () => {
  assert.match(newHouseholdCode(), /^[A-Za-z0-9]{24}$/);
  assert.notEqual(newHouseholdCode(), newHouseholdCode());
});

test('readHousehold prefers hash', () => {
  const A = 'a'.repeat(24), B = 'B'.repeat(24);
  assert.equal(readHousehold('#h=' + A, B), A);
  assert.equal(readHousehold('', B), B);
  assert.equal(readHousehold('#h=short', null), null);
  assert.equal(readHousehold('#h=short', B), B);
  assert.equal(readHousehold('', 'bad'), null);
});

test('subjectJosa picks 이/가 by final consonant', () => {
  assert.equal(subjectJosa('남편'), '남편이');
  assert.equal(subjectJosa('아내'), '아내가');
  assert.equal(subjectJosa('Tom'), 'Tom이');
  assert.equal(subjectJosa(''), '누군가');
});

test('normalizeDong adds 동 to bare numbers', () => {
  assert.equal(normalizeDong('103'), '103동');
  assert.equal(normalizeDong(' 103동 '), '103동');
  assert.equal(normalizeDong('상가'), '상가');
  assert.equal(normalizeDong(''), '');
});

test('householdFromText finds the code in a pasted link or bare code', () => {
  const A = 'AbC'.repeat(8);
  assert.equal(householdFromText(`https://our-parking.netlify.app/#h=${A}`), A);
  assert.equal(householdFromText(`우리 차 주차 위치 같이 봐요 https://x.app/#h=${A} `), A);
  assert.equal(householdFromText(`  ${A}  `), A);
  assert.equal(householdFromText('https://x.app/#h=short'), null);
  assert.equal(householdFromText(''), null);
});

test('formatLocation: home charging spot and other places', () => {
  assert.equal(formatLocation({ place: 'charge' }), '⚡ 집 충전 자리');
  assert.equal(formatLocation({ place: 'charge', dong: '103동' }), '⚡ 집 충전 자리');
  assert.equal(formatLocation({ place: 'other', placeText: ' 이마트 지하 2층 C-14 ' }), '📍 이마트 지하 2층 C-14');
  assert.equal(formatLocation({ place: 'other', placeText: '' }), '');
  assert.equal(formatLocation({ place: 'apt', dong: '103동', floor: '지상' }), '103동 · 지상');
});

test('rememberPlace keeps typed places, most recent first, max 6', () => {
  assert.deepEqual(rememberPlace([], '  회사 주차타워 '), ['회사 주차타워']);
  assert.deepEqual(rememberPlace(['A', 'B'], 'B'), ['B', 'A']);
  assert.deepEqual(rememberPlace(['A'], '   '), ['A']);
  assert.equal(rememberPlace(['1', '2', '3', '4', '5', '6'], '7').length, 6);
});

test('staleCars: cars whose latest record is over two days old, unless kept', () => {
  const now = Date.UTC(2026, 11, 21, 12);
  const H = 3600e3;
  const car = (id, ageH) => ({ id, name: id, latest: ageH == null ? null : { ts: now - ageH * H } });
  const cars = [car('fresh', 47), car('old', 49), car('never', null), car('kept', 72)];
  assert.equal(STALE_MS, 48 * H);
  assert.deepEqual(staleCars(cars, now, []).map((c) => c.id), ['old', 'kept']);
  assert.deepEqual(staleCars(cars, now, [staleKey(cars[3])]).map((c) => c.id), ['old']);
});

test('staleKey changes when a new record is saved, so a kept car is asked again later', () => {
  const a = staleKey({ id: 'c1', latest: { ts: 1 } });
  const b = staleKey({ id: 'c1', latest: { ts: 2 } });
  assert.notEqual(a, b);
  assert.equal(staleKey({ id: 'c1', latest: null }), null);
});
