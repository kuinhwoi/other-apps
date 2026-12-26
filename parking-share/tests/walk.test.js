import { test } from 'node:test';
import assert from 'node:assert/strict';
import { walkLinks } from '../js/walk.js';

const car = { lat: 37.325, lng: 127.108 };
const page = 'https://example.com/app/?x=1#h=SECRET';
const by = (list, id) => list.find((l) => l.id === id)?.url;

test('Naver opens a walking route from the current location to the named car', () => {
  const u = new URL(by(walkLinks(car, { name: '테슬라 & 나', page }), 'naver'));
  assert.equal(u.protocol + '//' + u.host + u.pathname, 'nmap://route/walk');
  assert.equal(u.searchParams.get('dlat'), '37.325');
  assert.equal(u.searchParams.get('dlng'), '127.108');
  assert.equal(u.searchParams.get('dname'), '테슬라 & 나');
  assert.equal(u.searchParams.has('slat'), false);
});

test('the household code never reaches a map app', () => {
  for (const l of walkLinks(car, { name: '차', page })) assert.doesNotMatch(l.url, /SECRET/);
});

test('names use %20, since map apps show + as a plus sign', () => {
  assert.match(by(walkLinks(car, { name: 'a b', page }), 'naver'), /dname=a%20b/);
});

test('Kakao walks from here when the position is known', () => {
  assert.equal(by(walkLinks(car, { name: '차', page }), 'kakao'), 'kakaomap://route?ep=37.325,127.108&by=foot');
  assert.equal(by(walkLinks(car, { name: '차', page, from: { lat: 37.1, lng: 127.2 } }), 'kakao'),
    'kakaomap://route?sp=37.1,127.2&ep=37.325,127.108&by=foot');
});

test('Google shows the car\'s spot, since it has no walking routes in Korea yet', () => {
  const list = walkLinks(car, { name: '차', page });
  assert.deepEqual(list.map((l) => l.id), ['naver', 'kakao', 'google']);
  assert.equal(by(list, 'google'), 'https://www.google.com/maps/search/?api=1&query=37.325%2C127.108');
});
