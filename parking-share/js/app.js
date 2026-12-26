import {
  FLOORS, formatLocation, relativeTime, rememberDong, rememberPlace, normalizeDong,
  newHouseholdCode, readHousehold, subjectJosa, householdFromText, staleCars, staleKey,
} from './model.js';
import { compressPhoto } from './image.js';
import { getPosition } from './geo.js';
import { reverseGeocode } from './address.js';
import { walkLinks } from './walk.js';
import { createStore } from './store.js';
import { CAR_SHAPES, CAR_COLORS, DEFAULT_ICON, normalizeIcon, carSvg } from './car-icon.js';

const $ = (s) => document.querySelector(s);
const view = $('#view');
const LS = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let household = readHousehold(location.hash, LS.get('ps:household'));
let myName = LS.get('ps:name');
let store = null;
let state = null;

// ---------- small helpers ----------
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

function askText(title, initial = '', placeholder = '') {
  const dlg = $('#ask');
  const input = $('#ask-input');
  $('#ask-title').textContent = title;
  input.value = initial;
  input.placeholder = placeholder;
  return new Promise((resolve) => {
    const done = (v) => { cleanup(); dlg.close(); resolve(v); };
    const onSubmit = (e) => { e.preventDefault(); const v = input.value.trim(); done(v || null); };
    const onCancel = () => done(null);
    const onClose = () => { if (dlg.open) return; /* stale close event from an earlier close */ cleanup(); resolve(null); };
    function cleanup() {
      $('#ask-form').removeEventListener('submit', onSubmit);
      $('#ask-cancel').removeEventListener('click', onCancel);
      dlg.removeEventListener('close', onClose);
    }
    $('#ask-form').addEventListener('submit', onSubmit);
    $('#ask-cancel').addEventListener('click', onCancel);
    dlg.addEventListener('close', onClose);
    dlg.showModal();
    input.focus();
  });
}

function persistHousehold() {
  LS.set('ps:household', household);
  const want = `#h=${household}`;
  if (location.hash !== want) history.replaceState(null, '', `${location.pathname}${location.search}${want}`);
}

const shareUrl = () => `${location.origin}${location.pathname}#h=${household}`;
const WALK_ICON = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M13.5 5.5c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zM9.8 8.9 7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3C14.8 12 16.8 13 19 13v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7"/></svg>';
const mapsUrl = (g) => `https://maps.google.com/?q=${g.lat},${g.lng}`;

// ---------- screens ----------
function showStart() {
  $('#btn-settings').hidden = true;
  view.innerHTML = `
    <section class="hero">
      <img src="icons/icon-512.png" alt="">
      <h2>주차 어디</h2>
      <p>우리 차 주차 위치를 둘이 같이 봐요</p>
      <div class="stack">
        <button class="btn primary block" id="btn-new">새로 시작하기</button>
        <p class="hint">배우자가 보낸 링크로 열면 바로 연결돼요.<br>홈 화면 아이콘에서 이 화면이 보이면, 받은 링크를 아래에 붙여넣으세요.</p>
        <form class="stack" id="join-form">
          <input type="text" id="join-link" autocomplete="off" inputmode="url" placeholder="받은 링크 붙여넣기">
          <button class="btn secondary block" type="submit">링크로 연결하기</button>
        </form>
      </div>
    </section>`;
  $('#btn-new').onclick = () => {
    household = newHouseholdCode();
    persistHousehold();
    route();
  };
  $('#join-form').onsubmit = (e) => {
    e.preventDefault();
    const code = householdFromText($('#join-link').value);
    if (!code) { toast('링크를 알아보지 못했어요. 받은 링크 전체를 붙여넣어 주세요.'); return; }
    household = code;
    persistHousehold();
    route();
  };
}

function showWho() {
  $('#btn-settings').hidden = true;
  view.innerHTML = `
    <section class="hero">
      <img src="icons/icon-512.png" alt="">
      <h2>누구세요?</h2>
      <p>주차 위치를 남길 때 "○○이 남김"으로 보여요.</p>
      <form class="stack" id="who-form">
        <input type="text" id="who-name" maxlength="12" autocomplete="nickname" placeholder="예: 남편, 아내, 이름" enterkeyhint="go">
        <button class="btn primary block" type="submit">시작</button>
      </form>
    </section>`;
  $('#who-form').onsubmit = (e) => {
    e.preventDefault();
    const v = $('#who-name').value.trim();
    if (!v) { $('#who-name').focus(); return; }
    myName = v;
    LS.set('ps:name', v);
    route();
  };
  $('#who-name').focus();
}

async function showApp() {
  $('#btn-settings').hidden = false;
  if (!store) {
    view.innerHTML = '<p class="hint">불러오는 중…</p>';
    try {
      store = await createStore(household);
    } catch (e) {
      console.error(e);
      view.innerHTML = '<div class="banner">연결하지 못했어요. 인터넷을 확인한 뒤 다시 열어 주세요.</div>';
      store = null;
      return;
    }
    store.subscribe((s) => {
      state = s;
      renderHome();
      if ($('#settings').open) renderSettings();
      askStaleSoon();
    });
  } else {
    renderHome();
  }
}

function renderHome() {
  if (!state) return;
  const now = Date.now();
  const parts = [];
  if (state.mode === 'demo') parts.push('<div class="banner">체험 모드 — 이 휴대폰에만 저장돼요. 배우자와 공유하려면 Firebase를 연결하세요 (SETUP.md).</div>');
  if (state.error) parts.push('<div class="banner">연결에 문제가 있어요. 마지막으로 받은 기록을 보여 드려요.</div>');
  if (state.loading && !state.cars.length) {
    parts.push('<p class="hint">불러오는 중…</p>');
  } else if (!state.cars.length) {
    parts.push(`
      <section class="hero">
        <h2>차를 추가해 주세요</h2>
        <p>예: 아반떼, 모닝</p>
        <div class="stack"><button class="btn primary block" data-act="add-car">차 추가</button></div>
      </section>`);
  }
  for (const car of state.cars) {
    const e = car.latest;
    const loc = e ? formatLocation(e) : '';
    const locHtml = !e
      ? '<p class="loc muted">아직 기록이 없어요</p>'
      : `<p class="loc${loc ? '' : ' muted'}">${esc(loc || (e.geo ? '지도 위치만 있어요' : '위치 정보 없음'))}</p>`;
    parts.push(`
      <article class="card">
        <div class="card-head">
          <h2><span class="car-ico">${carSvg(car.icon, 48)}</span>${esc(car.name)}${car.ev ? '<span class="ev-mark" title="전기차">⚡</span>' : ''}</h2>
          ${car.pending ? '<span class="badge">전송 대기 중</span>' : ''}
          ${e?.geo ? `<button class="walk-btn" data-act="walk" data-car="${esc(car.id)}" aria-label="${esc(car.name)}까지 걸어가는 길" title="걸어가는 길">${WALK_ICON}</button>` : ''}
        </div>
        <div class="loc-row">
          ${locHtml}
          ${e?.photo ? `<button class="thumb" data-act="photo" data-car="${esc(car.id)}" aria-label="사진 크게 보기"><img src="${esc(e.photo)}" alt=""></button>` : ''}
        </div>
        ${e?.memo ? `<p class="memo">📝 ${esc(e.memo)}</p>` : ''}
        ${e ? `<p class="meta">${esc(relativeTime(e.ts, now))} · ${esc(subjectJosa(e.by))} 남김</p>` : '<p class="meta"></p>'}
        <div class="card-actions">
          ${e?.geo ? `<a class="btn secondary block" href="${mapsUrl(e.geo)}" target="_blank" rel="noopener">📍 지도에서 보기</a>` : ''}
          <button class="btn primary block" data-act="park" data-car="${esc(car.id)}">주차했어요</button>
        </div>
      </article>`);
  }
  view.innerHTML = parts.join('');
}

view.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const car = state?.cars.find((c) => c.id === b.dataset.car);
  if (b.dataset.act === 'park' && car) openPark(car);
  if (b.dataset.act === 'photo' && car?.latest?.photo) openViewer(car.latest.photo);
  if (b.dataset.act === 'walk' && car?.latest?.geo) openWalk(car);
  if (b.dataset.act === 'add-car') addCar();
});

// ---------- walk to the car ----------
const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let walkOpenId = 0;

function openWalk(car) {
  const id = ++walkOpenId;
  const geo = car.latest.geo;
  const links = (from) => walkLinks(geo, { name: `${car.name} 주차 위치`, page: location.href, from, ios: IS_IOS });
  $('#walk-links').innerHTML = links(null)
    .map((l) => `<a class="btn secondary block" data-map="${l.id}" href="${esc(l.url)}">${l.label}</a>`)
    .join('');
  $('#walk-title').innerHTML = `<span class="car-ico">${carSvg(car.icon, 44)}</span> ${esc(car.name)}`;
  $('#walk').showModal();
  getPosition(8000).then((g) => {
    if (!g || id !== walkOpenId || !$('#walk').open) return;
    // Only touch the address, so a tap in progress is not lost.
    for (const l of links(g)) {
      $(`#walk-links [data-map="${l.id}"]`)?.setAttribute('href', l.url);
    }
  });
}
$('#walk-close').addEventListener('click', () => $('#walk').close());
// Close after the link has been followed, so coming back shows the cards.
$('#walk-links').addEventListener('click', (e) => { if (e.target.closest('a')) setTimeout(() => $('#walk').close(), 500); });

async function addCar() {
  const r = await editCar(null);
  if (r) await store.addCar(r.name, r.icon, r.ev);
}

// ---------- records over two days old ----------
// "그대로 두기" is saved in the shared settings, so both phones stop asking about that
// record. Any other answer (or closing the popup) only skips it until the app is reopened.
const askedThisVisit = new Set();
let staleTimer = null;
let staleCar = null;

const keptKeys = () => state?.settings.staleKept || [];

function askStaleSoon() {
  clearTimeout(staleTimer);
  staleTimer = setTimeout(askStale, 600);
}

function askStale() {
  if (!state || state.loading || document.querySelector('dialog[open]')) return;
  const car = staleCars(state.cars, Date.now(), [...keptKeys(), ...askedThisVisit])[0];
  if (!car) return;
  askedThisVisit.add(staleKey(car));
  staleCar = car;
  const e = car.latest;
  $('#stale-title').innerHTML = `<span class="car-ico">${carSvg(car.icon, 44)}</span> ${esc(car.name)}`;
  $('#stale-loc').textContent = formatLocation(e) || (e.geo ? '지도 위치만 있어요' : '위치 정보 없음');
  $('#stale-meta').textContent = `${relativeTime(e.ts)} · ${subjectJosa(e.by)} 남김`;
  $('#stale').showModal();
}

$('#stale').addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-stale]');
  const car = staleCar;
  if (!b || !car) return;
  staleCar = null;
  $('#stale').close();
  const act = b.dataset.stale;
  if (act === 'new') {
    const fresh = state?.cars.find((c) => c.id === car.id);
    if (fresh) openPark(fresh);
  } else if (act === 'clear') {
    await store.clearParking(car.id);
    toast('기존 기록을 지웠어요');
  } else if (act === 'keep') {
    await store.saveSettings({ staleKept: [staleKey(car), ...keptKeys()].slice(0, 20) });
  }
  if (act !== 'new') askStaleSoon();
});

// ---------- car add / edit sheet ----------
const carSheet = { icon: { ...DEFAULT_ICON } };

$('#car-shapes').innerHTML = CAR_SHAPES.map((sh) =>
  `<button type="button" data-shape="${sh.id}" aria-pressed="false">${carSvg({ shape: sh.id, color: 'gray' }, 52)}<span>${sh.label}</span></button>`).join('');
$('#car-colors').innerHTML = CAR_COLORS.map((c) =>
  `<button type="button" data-color="${c.id}" aria-pressed="false"><span class="swatch" style="background:${c.hex}"></span>${c.label}</button>`).join('');

function paintCarSheet() {
  const { shape, color } = carSheet.icon;
  $('#car-preview').innerHTML = carSvg(carSheet.icon, 120);
  for (const b of $('#car-shapes').children) b.setAttribute('aria-pressed', String(b.dataset.shape === shape));
  for (const b of $('#car-colors').children) b.setAttribute('aria-pressed', String(b.dataset.color === color));
}
$('#car-shapes').addEventListener('click', (e) => {
  const b = e.target.closest('[data-shape]');
  if (b) { carSheet.icon.shape = b.dataset.shape; paintCarSheet(); }
});
$('#car-colors').addEventListener('click', (e) => {
  const b = e.target.closest('[data-color]');
  if (b) { carSheet.icon.color = b.dataset.color; paintCarSheet(); }
});

/** Opens the car sheet. Resolves {name, icon} on save, null on cancel. */
function editCar(car) {
  const dlg = $('#car');
  const input = $('#car-name');
  carSheet.icon = normalizeIcon(car?.icon);
  $('#car-title').textContent = car ? '차 바꾸기' : '차 추가';
  input.value = car?.name || '';
  $('#car-ev').checked = car?.ev === true;
  paintCarSheet();
  return new Promise((resolve) => {
    const done = (v) => { cleanup(); dlg.close(); resolve(v); };
    const onSubmit = (e) => {
      e.preventDefault();
      const name = input.value.trim();
      if (!name) { toast('차 이름을 적어 주세요'); input.focus(); return; }
      done({ name, icon: { ...carSheet.icon }, ev: $('#car-ev').checked });
    };
    const onCancel = () => done(null);
    const onClose = () => { if (dlg.open) return; /* stale close event from an earlier close */ cleanup(); resolve(null); };
    function cleanup() {
      $('#car-form').removeEventListener('submit', onSubmit);
      $('#car-cancel').removeEventListener('click', onCancel);
      dlg.removeEventListener('close', onClose);
    }
    $('#car-form').addEventListener('submit', onSubmit);
    $('#car-cancel').addEventListener('click', onCancel);
    dlg.addEventListener('close', onClose);
    dlg.showModal();
  });
}

function openViewer(src) {
  $('#viewer-img').src = src;
  $('#viewer').showModal();
}
$('#viewer').addEventListener('click', () => $('#viewer').close());

// ---------- park sheet ----------
const park = { car: null, place: 'apt', floor: '', photo: null, geo: undefined, geoPromise: null, photoBusy: null, saving: false };

function setFloor(f) {
  park.floor = f;
  for (const b of $('#floor-seg').children) b.setAttribute('aria-pressed', String(b.dataset.floor === f));
}

function setPlace(p) {
  park.place = p;
  for (const b of $('#place-seg').children) b.setAttribute('aria-pressed', String(b.dataset.place === p));
  $('#apt-fields').hidden = p !== 'apt';
  $('#other-fields').hidden = p !== 'other';
  $('#charge-fields').hidden = p !== 'charge';
  $('#btn-fav-add').hidden = p === 'charge';
}

function renderPlaceChips() {
  const cur = $('#in-place').value.trim();
  $('#place-chips').innerHTML = (state?.settings.places || [])
    .map((t) => `<button type="button" class="chip" data-placetext="${esc(t)}" aria-pressed="${t === cur}">${esc(t)}</button>`)
    .join('');
}

function renderDongChips() {
  const cur = normalizeDong($('#in-dong').value);
  $('#dong-chips').innerHTML = (state?.settings.dongs || [])
    .map((d) => `<button type="button" class="chip" data-dong="${esc(d)}" aria-pressed="${d === cur}">${esc(d)}</button>`)
    .join('');
}

function renderFavs() {
  $('#fav-row').innerHTML = (state?.settings.favorites || [])
    .map((f, i) => `<button type="button" class="chip fav" data-fav="${i}">${esc(f.label)}</button>`)
    .join('');
}

function setPhoto(dataUrl) {
  park.photo = dataUrl;
  $('#photo-preview').hidden = !dataUrl;
  $('#photo-remove').hidden = !dataUrl;
  if (dataUrl) $('#photo-preview').src = dataUrl;
  else $('#photo-preview').removeAttribute('src');
  $('#photo-label').textContent = dataUrl ? '다시 찍기' : '사진 찍기';
}

function openPark(car) {
  park.car = car;
  park.geo = undefined;
  park.photoBusy = null;
  $('#park-title').innerHTML = `<span class="car-ico">${carSvg(car.icon, 44)}</span> ${esc(car.name)} 주차 위치`;
  $('#park-form').reset();
  setPhoto(null);
  setFloor('');
  $('#place-seg').classList.toggle('three', car.ev === true);
  $('#place-seg [data-place="charge"]').hidden = car.ev !== true;
  setPlace('apt');
  renderDongChips();
  renderPlaceChips();
  renderFavs();
  $('#geo-status').textContent = '📍 위치 확인 중…';
  park.geoPromise = getPosition(8000).then((g) => {
    park.geo = g;
    if ($('#park').open && park.car === car) {
      $('#geo-status').textContent = g ? `📍 지도 위치 저장됨 (오차 약 ${g.acc}m)` : '📍 지도 위치를 못 가져왔어요 (괜찮아요, 그냥 저장돼요)';
    }
    return g;
  });
  const save = $('#park-save');
  save.disabled = false;
  save.textContent = '저장';
  $('#park').showModal();
}

$('#floor-seg').innerHTML = FLOORS.map((f) => `<button type="button" data-floor="${f}" aria-pressed="false">${f}</button>`).join('');
$('#floor-seg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-floor]');
  if (b) setFloor(park.floor === b.dataset.floor ? '' : b.dataset.floor);
});
$('#dong-chips').addEventListener('click', (e) => {
  const b = e.target.closest('[data-dong]');
  if (!b) return;
  const input = $('#in-dong');
  input.value = normalizeDong(input.value) === b.dataset.dong ? '' : b.dataset.dong;
  renderDongChips();
});
$('#in-dong').addEventListener('input', renderDongChips);
$('#place-seg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-place]');
  if (b) setPlace(b.dataset.place);
});
$('#place-chips').addEventListener('click', (e) => {
  const b = e.target.closest('[data-placetext]');
  if (!b) return;
  const input = $('#in-place');
  input.value = input.value.trim() === b.dataset.placetext ? '' : b.dataset.placetext;
  renderPlaceChips();
});
$('#in-place').addEventListener('input', renderPlaceChips);
$('#btn-here').addEventListener('click', async () => {
  const btn = $('#btn-here');
  if (btn.getAttribute('aria-busy') === 'true') return;
  const car = park.car;
  btn.setAttribute('aria-busy', 'true');
  try {
    // Reuse the fix the sheet already started; try once more if it failed.
    let g = await park.geoPromise;
    if (!g) {
      g = await getPosition(8000);
      if (g && park.car === car) {
        park.geo = g;
        park.geoPromise = Promise.resolve(g);
        $('#geo-status').textContent = `📍 지도 위치 저장됨 (오차 약 ${g.acc}m)`;
      }
    }
    if (!$('#park').open || park.car !== car) return;
    if (!g) { toast('지금 위치를 못 찾았어요. 위치 권한을 확인해 주세요'); return; }
    const text = await reverseGeocode(g.lat, g.lng);
    if (!$('#park').open || park.car !== car) return;
    if (!text) { toast('주소를 못 가져왔어요. 직접 적어 주세요'); return; }
    const input = $('#in-place');
    input.value = text;
    renderPlaceChips();
    toast('지금 위치를 넣었어요. 층·기둥을 덧붙여 보세요');
  } finally {
    btn.removeAttribute('aria-busy');
  }
});
$('#fav-row').addEventListener('click', (e) => {
  const b = e.target.closest('[data-fav]');
  const f = b && state?.settings.favorites[Number(b.dataset.fav)];
  if (!f) return;
  if (f.place === 'other') {
    setPlace('other');
    $('#in-place').value = f.placeText || '';
    renderPlaceChips();
    return;
  }
  setPlace('apt');
  $('#in-dong').value = f.dong || '';
  $('#in-pillar').value = f.pillar || '';
  setFloor(f.floor || '');
  renderDongChips();
});
$('#in-photo').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  $('#photo-label').textContent = '사진 줄이는 중…';
  park.photoBusy = compressPhoto(file);
  const url = await park.photoBusy;
  park.photoBusy = null;
  setPhoto(url);
  if (!url) toast('사진을 줄이지 못했어요. 사진 없이 저장할 수 있어요.');
});
$('#photo-remove').addEventListener('click', () => setPhoto(null));
$('#park-cancel').addEventListener('click', () => $('#park').close());
$('#btn-fav-add').addEventListener('click', async () => {
  let fav;
  if (park.place === 'other') {
    fav = { place: 'other', placeText: $('#in-place').value.trim() };
    if (!fav.placeText) { toast('장소를 먼저 적어 주세요'); return; }
  } else {
    fav = {
      dong: normalizeDong($('#in-dong').value),
      floor: park.floor,
      pillar: $('#in-pillar').value.trim(),
    };
    if (!fav.dong && !fav.floor && !fav.pillar) { toast('동·층·기둥 중 하나를 먼저 골라 주세요'); return; }
  }
  const label = await askText('즐겨찾기 이름', '', '예: 집, 회사');
  if (!label) return;
  await store.saveSettings({ favorites: [...(state.settings.favorites || []), { label, ...fav }].slice(0, 8) });
  renderFavs();
  toast('즐겨찾기에 추가했어요');
});

$('#park-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const car = park.car;
  if (!car || park.saving) return;
  // Read the form now: the waits below can take up to 8 s underground.
  const place = park.place === 'charge' && car.ev !== true ? 'apt' : park.place;
  const apt = place === 'apt';
  const dong = apt ? normalizeDong($('#in-dong').value) : '';
  const placeText = place === 'other' ? $('#in-place').value.trim() : '';
  if (place === 'other' && !placeText) { toast('장소를 적어 주세요'); $('#in-place').focus(); return; }
  const form = {
    place,
    placeText,
    dong,
    floor: apt ? park.floor : '',
    pillar: apt ? $('#in-pillar').value.trim() : '',
    memo: $('#in-memo').value.trim(),
  };
  const geoPromise = park.geoPromise;
  const save = $('#park-save');
  park.saving = true;
  save.disabled = true;
  $('#park-cancel').disabled = true;
  let photoDropped = false;
  try {
    if (park.photoBusy) {
      save.textContent = '사진 줄이는 중…';
      photoDropped = !(await park.photoBusy);
    }
    const photo = park.photo;
    if (park.geo === undefined) save.textContent = '위치 확인 중…';
    const geo = await geoPromise;
    await store.saveParking(car.id, { ts: Date.now(), by: myName || '', ...form, photo, geo: geo || null });
    if (dong) await store.saveSettings({ dongs: rememberDong(state.settings.dongs || [], dong) });
    if (placeText) await store.saveSettings({ places: rememberPlace(state.settings.places || [], placeText) });
    $('#park').close();
    toast(photoDropped ? '저장했어요 (사진은 줄이지 못해 빠졌어요)' : '저장했어요');
  } catch (err) {
    console.error(err);
    toast('저장하지 못했어요. 다시 눌러 주세요.');
  } finally {
    park.saving = false;
    save.disabled = false;
    save.textContent = '저장';
    $('#park-cancel').disabled = false;
  }
});
// While saving, Esc / Android back must not close the sheet (the save would finish unseen).
$('#park').addEventListener('cancel', (e) => { if (park.saving) e.preventDefault(); });

// ---------- settings ----------
$('#btn-settings').addEventListener('click', () => { renderSettings(); $('#settings').showModal(); });
$('#settings-close').addEventListener('click', () => $('#settings').close());

function renderSettings() {
  const s = state || { cars: [], settings: { favorites: [] }, mode: 'demo' };
  $('#settings-body').innerHTML = `
    <section class="set-section">
      <h3>배우자와 공유</h3>
      ${s.mode === 'demo' ? '<p class="banner">지금은 체험 모드라 링크를 보내도 기록이 공유되지 않아요. SETUP.md대로 Firebase를 연결하면 공유돼요.</p>' : '<p class="set-note">이 링크를 배우자에게 보내면 같은 기록을 봐요. 다른 사람에게는 보내지 마세요.</p>'}
      <p class="share-url">${esc(shareUrl())}</p>
      <button class="btn primary block" data-set="share">링크 보내기</button>
    </section>
    <section class="set-section">
      <h3>내 이름</h3>
      <div class="row"><span class="grow">${esc(myName || '')}</span><button class="btn secondary small" data-set="name">바꾸기</button></div>
    </section>
    <section class="set-section">
      <h3>차</h3>
      ${s.cars.map((c) => `
        <div class="row"><span class="grow"><span class="car-ico">${carSvg(c.icon, 40)}</span> ${esc(c.name)}</span>
          <button class="btn secondary small" data-set="edit" data-id="${esc(c.id)}">바꾸기</button>
          <button class="btn secondary small danger" data-set="remove" data-id="${esc(c.id)}">삭제</button>
        </div>`).join('')}
      <button class="btn secondary block" data-set="add-car" style="margin-top:10px">+ 차 추가</button>
    </section>
    <section class="set-section">
      <h3>즐겨찾기</h3>
      ${(s.settings.favorites || []).length ? '' : '<p class="set-note">주차 위치를 남길 때 "☆ 이 위치를 즐겨찾기에 추가"로 만들 수 있어요.</p>'}
      ${(s.settings.favorites || []).map((f, i) => `
        <div class="row"><span class="grow">★ ${esc(f.label)} <small class="set-note">${esc(formatLocation(f))}</small></span>
          <button class="btn secondary small danger" data-set="fav-del" data-i="${i}">삭제</button>
        </div>`).join('')}
    </section>
    <section class="set-section">
      <h3>홈 화면에 추가</h3>
      <p class="set-note">아이폰: Safari 아래 공유 버튼 → "홈 화면에 추가"<br>안드로이드: Chrome 오른쪽 위 ⋮ → "홈 화면에 추가"</p>
    </section>`;
}

$('#settings-body').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-set]');
  if (!b) return;
  const act = b.dataset.set;
  if (act === 'share') {
    const url = shareUrl();
    try {
      if (navigator.share) await navigator.share({ title: '주차 어디', text: '우리 차 주차 위치 같이 봐요', url });
      else { await navigator.clipboard.writeText(url); toast('링크를 복사했어요'); }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        try { await navigator.clipboard.writeText(url); toast('링크를 복사했어요'); } catch { toast('링크를 길게 눌러 복사해 주세요'); }
      }
    }
  } else if (act === 'name') {
    const v = await askText('내 이름', myName || '');
    if (v) { myName = v; LS.set('ps:name', v); renderSettings(); }
  } else if (act === 'add-car') {
    await addCar();
  } else if (act === 'edit') {
    const car = state.cars.find((c) => c.id === b.dataset.id);
    const r = car && await editCar(car);
    if (r) {
      if (r.name !== car.name) await store.renameCar(car.id, r.name);
      const old = normalizeIcon(car.icon);
      if (r.icon.shape !== old.shape || r.icon.color !== old.color) await store.setCarIcon(car.id, r.icon);
      if (r.ev !== (car.ev === true)) await store.setCarEv(car.id, r.ev);
    }
  } else if (act === 'remove') {
    const car = state.cars.find((c) => c.id === b.dataset.id);
    if (car && confirm(`"${car.name}" 차와 주차 기록을 모두 지울까요? 되돌릴 수 없어요.`)) await store.removeCar(car.id);
  } else if (act === 'fav-del') {
    const favs = [...(state.settings.favorites || [])];
    favs.splice(Number(b.dataset.i), 1);
    await store.saveSettings({ favorites: favs });
  }
});

// ---------- boot ----------
function route() {
  if (!household) return showStart();
  persistHousehold();
  if (!myName) return showWho();
  return showApp();
}

addEventListener('hashchange', () => {
  const h = readHousehold(location.hash, null);
  if (h && h !== household) location.reload();
});
setInterval(() => { if (state && document.visibilityState === 'visible' && !$('#park').open) renderHome(); }, 30_000);
setInterval(() => { if (document.visibilityState === 'visible') askStaleSoon(); }, 60_000);
// A popup that was skipped because another sheet was open gets its turn when that sheet closes.
for (const d of document.querySelectorAll('dialog')) d.addEventListener('close', () => { if (d.id !== 'stale') askStaleSoon(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  renderHome();
  askStaleSoon();
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('sw', e));
}

route();
