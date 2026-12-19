# 주차 어디 (Parking Share) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A mobile-first PWA where a couple records where each car is parked (동 · 층 · 기둥 · photo · GPS) and sees the other's latest entry in real time.

**Architecture:** Static files, no build step. Pure logic in `js/model.js` / `js/image.js` (unit-tested with `node --test`). `js/store.js` exposes one store interface with two backends: Firebase (Firestore + anonymous auth, loaded from the gstatic CDN) and a localStorage "demo" backend used when `js/config.js` has no Firebase config — so the whole UI runs and is testable before the user creates a Firebase project. A service worker caches the app shell; Firestore's persistent local cache handles offline reads/writes.

**Tech Stack:** HTML/CSS/vanilla ES modules, Firebase JS SDK 11 (modular, CDN ESM), Node 26 built-in test runner, Python + Pillow for icon generation, Netlify Drop for hosting.

**Spec:** `parking-share/docs/2026-12-19-parking-share-design.md`

All paths below are relative to `parking-share/`.

## Global Constraints

- No signup/login screens; access = secret household code (24 chars, `[A-Za-z0-9]`) in the URL hash `#h=<code>`.
- Floor choices are exactly two: `지상`, `지하 1층`.
- Display order of a location: `{동} · {층} · {기둥} 기둥` (omit empty parts), e.g. `103동 · 지하 1층 · B-17 기둥`.
- Keep max 5 entries per car; show only the latest.
- Photo: long side ≤ 800px, JPEG ≤ 120 KB, stored inline (no Firebase Storage).
- Layout works at 360px width; tap targets ≥ 48px; body text ≥ 17px; follows `prefers-color-scheme`; `[주차했어요]` sits at the bottom (thumb zone); respects iOS safe areas.
- Numeric inputs (동, 기둥 when numeric) use `inputmode="numeric"`; 기둥 field is free text (e.g. `B-17`) with `inputmode="text"`.
- App name on home screen: `주차 어디`. Icon: blue rounded square, white bold "P", small car + heart below; sizes 180 (apple-touch), 192, 512, 512-maskable.
- No heavy libraries; first screen < 1s.
- Cost 0: Firebase Spark plan only (Firestore + Anonymous Auth).

## Review Focus

1. **iOS home-screen app has storage separate from Safari** → the household code must survive via the URL: app always keeps `#h=<code>` in the address (`history.replaceState`) so the saved home-screen URL carries it; on load, hash beats localStorage. (Task 1 test `readHousehold prefers hash`; Task 5 browser check.)
2. **GPS denied or slow underground** → saving never blocks more than 8 s; entry saves with `geo: null`, card hides the map button. (Task 2 `getPosition` timeout; Task 5 check with geolocation denied.)
3. **No signal in the basement** → save succeeds locally and the card shows `전송 대기 중` until synced. (Task 3 `pending` flag from Firestore `hasPendingWrites`; demo backend always `false`.)
4. **Huge phone photo (12 MP)** → compressed to ≤ 120 KB, never fails the save; if compression fails, save without photo and tell the user. (Task 2 tests `fitSize`, `pickQuality`.)
5. **Both spouses save the same car at nearly the same time** → no lost or corrupted entry: each entry is its own Firestore document; latest = highest `ts`. (Task 3 design; Task 1 test `latestOf`.)

---

### Task 1: Project setup + pure model logic

**Files:**
- Create: `package.json` (`{"type":"module","scripts":{"test":"node --test tests/"}}`), `.gitignore`, `js/model.js`, `tests/model.test.js`
- Run `git init` in `parking-share/` (process call: the folder had no repo).

**Interfaces — Produces (`js/model.js`):**
- `FLOORS = ['지상', '지하 1층']`
- `formatLocation(entry: {dong?:string, floor?:string, pillar?:string}) -> string`
- `relativeTime(ts:number, now:number) -> string` — `방금`, `N분 전`, `N시간 전`, `어제 오후 7:12`, else `12월 3일 오후 7:12`
- `rememberDong(list:string[], dong:string) -> string[]` — normalized `"103"`→`"103동"`, most-recent first, deduped, max 6
- `latestOf(entries:Entry[]) -> Entry|null` — highest `ts`
- `newHouseholdCode(rand=crypto.getRandomValues) -> string` (24 chars)
- `readHousehold(hash:string, stored:string|null) -> string|null` — valid code from `#h=` wins, else stored, else null
- `Entry = {id, carId, ts, by, dong, floor, pillar, memo, photo /*dataURL|null*/, geo /*{lat,lng,acc}|null*/}`

- [ ] **Step 1: Write failing tests** in `tests/model.test.js`:
  - `formatLocation({dong:'103동',floor:'지하 1층',pillar:'B-17'}) === '103동 · 지하 1층 · B-17 기둥'`; `formatLocation({floor:'지상'}) === '지상'`; `formatLocation({}) === ''`
  - `relativeTime(now-30e3, now) === '방금'`; `relativeTime(now-5*60e3, now) === '5분 전'`; `relativeTime(now-3*3600e3, now) === '3시간 전'`; yesterday 19:12 → `'어제 오후 7:12'`
  - `rememberDong(['101동','103동'], '103') ` deep-equals `['103동','101동']`; 7 distinct dongs → length 6; `rememberDong(l, '')` returns `l` unchanged
  - `latestOf([{ts:1},{ts:3},{ts:2}]).ts === 3`; `latestOf([]) === null`
  - `newHouseholdCode()` matches `/^[A-Za-z0-9]{24}$/`
  - `readHousehold prefers hash`: `readHousehold('#h=' + A, B) === A`; `readHousehold('', B) === B`; `readHousehold('#h=short', null) === null`
- [ ] **Step 2:** Run `npm test` — expect FAIL (module not found).
- [ ] **Step 3:** Implement `js/model.js` (use `Intl`-free manual formatting for 오전/오후 so Node and browsers agree).
- [ ] **Step 4:** Run `npm test` — expect all PASS.
- [ ] **Step 5:** Commit `feat: model logic`.

### Task 2: Photo compression + geolocation helpers

**Files:** Create `js/image.js`, `js/geo.js`, `tests/image.test.js`

**Interfaces — Produces:**
- `fitSize(w:number, h:number, max=800) -> {w,h}` — scale down keeping ratio, never up, integers
- `pickQuality(sizeAt:(q:number)=>number, limit=120_000) -> number|null` — tries `[0.8, 0.7, 0.6, 0.5, 0.4]`, returns first q whose size ≤ limit, else null
- `compressPhoto(file:File) -> Promise<string|null>` — browser only: `createImageBitmap` (fallback `<img>`) → canvas at `fitSize` → `toDataURL('image/jpeg', q)` via `pickQuality`; returns null on any failure
- `getPosition(timeoutMs=8000) -> Promise<{lat,lng,acc}|null>` (`js/geo.js`) — resolves null on denial, error, unsupported, or timeout; never rejects

- [ ] **Step 1: Write failing tests**: `fitSize(4000,3000)` → `{w:800,h:600}`; `fitSize(3000,4000)` → `{w:600,h:800}`; `fitSize(500,300)` → `{w:500,h:300}`; `pickQuality(q=>q*200_000)` → `0.6`; `pickQuality(()=>999_999)` → `null`.
- [ ] **Step 2:** `npm test` — FAIL.
- [ ] **Step 3:** Implement both files.
- [ ] **Step 4:** `npm test` — PASS.
- [ ] **Step 5:** Commit `feat: photo compression and geolocation helpers`.

### Task 3: Store (demo + Firebase backends) and security rules

**Files:** Create `js/config.js`, `js/store.js`, `js/store-demo.js`, `js/store-firebase.js`, `firestore.rules`, `tests/store-demo.test.js`

**Interfaces:**
- Consumes: `newHouseholdCode`, `latestOf` (Task 1)
- `js/config.js`: `export const firebaseConfig = null;` (user pastes their config object here; null ⇒ demo mode)
- Produces `createStore(household:string) -> Promise<Store>` (`js/store.js`, picks backend by `firebaseConfig`)
- `Store`:
  - `subscribe(cb:(state:{cars:Car[], settings:{dongs:string[], favorites:Fav[]}, mode:'demo'|'firebase'})=>void) -> unsubscribe`
  - `saveParking(carId:string, entry:Omit<Entry,'id'|'carId'>) -> Promise<void>` — also prunes that car's entries beyond 5 (best effort)
  - `addCar(name:string) -> Promise<string /*carId*/>`, `renameCar(carId, name)`, `removeCar(carId)`
  - `saveSettings(patch:Partial<Settings>) -> Promise<void>`
- `Car = {id, name, latest:Entry|null, pending:boolean}`; `Fav = {label, dong, floor, pillar}`
- Firestore layout: `households/{code}/cars/{carId}` `{name, createdAt}`; `households/{code}/cars/{carId}/entries/{entryId}` (Entry fields); `households/{code}/meta/settings` `{dongs, favorites}`. Latest via `orderBy('ts','desc'), limit(1)` listener per car with `includeMetadataChanges:true`; `pending = snapshot.metadata.hasPendingWrites`.
- Firebase init: `initializeFirestore(app, {localCache: persistentLocalCache({tabManager: persistentMultipleTabManager()})})`, `signInAnonymously` before first read. SDK imported from `https://www.gstatic.com/firebasejs/11.0.2/firebase-{app,auth,firestore}.js`.
- `firestore.rules`:
  ```
  rules_version = '2';
  service cloud.firestore {
    match /databases/{db}/documents {
      match /households/{code}/{rest=**} {
        allow read, write: if request.auth != null && code.size() == 24;
      }
    }
  }
  ```
  (no rule on `households` itself ⇒ listing households is denied, so a code can't be discovered)

- [ ] **Step 1: Write failing tests** for the demo backend with an injected in-memory `storage` object: `addCar('아반떼')` then subscribe → one car named `아반떼` with `latest:null`; six `saveParking` calls with ts 1..6 → `latest.ts === 6` and stored entries length 5; `saveSettings({dongs:['103동']})` reflected in state; `mode === 'demo'`.
- [ ] **Step 2:** `npm test` — FAIL.
- [ ] **Step 3:** Implement `store-demo.js` (localStorage key `ps:<code>`, `BroadcastChannel('ps')` for cross-tab updates), `store-firebase.js`, `store.js`, `config.js`, `firestore.rules`.
- [ ] **Step 4:** `npm test` — PASS.
- [ ] **Step 5:** Commit `feat: store with demo and firebase backends`.

### Task 4: Icons, manifest, service worker

**Files:** Create `tools/make_icons.py`, `icons/icon-180.png`, `icons/icon-192.png`, `icons/icon-512.png`, `icons/icon-512-maskable.png`, `manifest.webmanifest`, `sw.js`

- Icon: background `#1E63E9` rounded square (radius 22% — maskable version full-bleed square with content inside the central 80%), white bold "P" ~55% height, below it a small white car silhouette with a coral `#FF6B6B` heart. Draw with Pillow primitives; font fallback chain `malgunbd.ttf` → `arialbd.ttf` → default.
- Manifest: `name`/`short_name` `주차 어디`, `start_url "./"`, `display "standalone"`, `background_color "#0F172A"`, `theme_color "#1E63E9"`, the four icons (maskable has `"purpose":"maskable"`).
- `sw.js`: cache name `ps-v1`; precache app shell (`./`, `index.html`, `styles.css`, all `js/*.js`, manifest, icons); fetch = cache-first for same-origin shell, stale-while-revalidate for `www.gstatic.com/firebasejs/`, network-only for everything else (Firestore traffic must not be cached).

- [ ] **Step 1:** Write and run `python tools/make_icons.py` — expect four PNGs with exact sizes (verify with `python -c "from PIL import Image;..."` printing sizes `180x180, 192x192, 512x512, 512x512`).
- [ ] **Step 2:** Open `icons/icon-512.png` and look at it; adjust until the P, car and heart read clearly at 48px.
- [ ] **Step 3:** Write manifest and `sw.js`.
- [ ] **Step 4:** Commit `feat: icons, manifest, service worker`.

### Task 5: UI (index.html, styles.css, js/app.js) + browser verification

**Files:** Create `index.html`, `styles.css`, `js/app.js`, `.claude/launch.json` at the session root (`python -m http.server 5173 --directory parking-share`)

**Interfaces — Consumes:** everything above.

Screens (single page, sections toggled):
1. **Start** (no household): buttons `새로 시작하기` (creates code) and text `배우자에게 받은 링크로 열면 바로 연결돼요`.
2. **Who** (no name in localStorage `ps:name`): `누구세요?` text input + `시작` button.
3. **Home**: car cards (spec layout: big location line, photo thumbnail, `{relativeTime} · {by}이 남김`, `전송 대기 중` badge when pending, `[지도에서 보기]` → `https://maps.google.com/?q={lat},{lng}` only when geo, `[주차했어요]` full-width at bottom of each card). Empty state: `차를 추가해 주세요` + `[차 추가]`. Header gear → Settings. Demo mode shows a small `체험 모드 (이 휴대폰에만 저장)` banner.
4. **Park sheet** (bottom sheet): favorites row; dong buttons from `settings.dongs` + `+ 직접 입력` (numeric); floor toggle `[지상] [지하 1층]`; 기둥 text; `📷 사진` (`<input type=file accept="image/*" capture="environment">`) with preview; 메모; `[저장]`. On open, start `getPosition()` immediately; on save await it (≤ 8 s) with button text `위치 확인 중…`. After save: `rememberDong`, close sheet, toast `저장했어요`. Photo compression failure → toast `사진을 줄이지 못해 사진 없이 저장했어요`.
5. **Settings**: my name, cars (add/rename/delete with confirm), favorites (save current form as favorite / delete), `공유 링크 복사` (`navigator.share` when available, else clipboard) showing the full URL with `#h=`.
- Always `history.replaceState(null,'', '#h=' + code)` after household resolves; save code to localStorage `ps:household`.
- Register `sw.js`; tap photo thumbnail → full-screen view.

- [ ] **Step 1:** Build the three files.
- [ ] **Step 2:** Start preview (`.claude/launch.json` → `parking-share` on port 5173); resize to mobile (375×812). Walk through: 새로 시작 → name → 차 추가 → 주차했어요 with 103동/지하 1층/B-17 + photo → card shows `103동 · 지하 1층 · B-17 기둥` and thumbnail; URL contains `#h=`; no console errors.
- [ ] **Step 3:** Second tab with same URL → after saving in tab 1, tab 2 updates (BroadcastChannel). Reload with geolocation denied → save still finishes, no map button.
- [ ] **Step 4:** Check 360px width: no horizontal scroll (`document.documentElement.scrollWidth <= 360`); dark scheme readable; Lighthouse-free check that manifest + icons load (no 404 in network list).
- [ ] **Step 5:** `npm test` still passes; commit `feat: mobile UI`.

### Task 6: Setup guide (Korean) for Firebase + Netlify

**Files:** Create `SETUP.md`

Content, numbered, plain Korean for a non-developer: (1) console.firebase.google.com → 프로젝트 만들기 (Analytics 끄기); (2) 웹 앱 추가 → 나온 `firebaseConfig`를 `js/config.js`에 붙여넣기; (3) Authentication → 익명 로그인 켜기; (4) Firestore Database 만들기 (서울 `asia-northeast3`, 프로덕션 모드) → 규칙 탭에 `firestore.rules` 내용 붙여넣고 게시; (5) app.netlify.com/drop 에 `parking-share` 폴더 끌어다 놓기 (docs/tests/tools 제외 안내, or a `deploy/` copy); (6) 휴대폰에서 열기 → 새로 시작 → 설정의 공유 링크를 배우자에게 보내기; (7) 홈 화면에 추가 (아이폰: Safari 공유 → 홈 화면에 추가 / 안드로이드: Chrome 메뉴 → 홈 화면에 추가) — 아이폰은 반드시 공유 링크로 연 상태에서 추가.

- [ ] **Step 1:** Write `SETUP.md`.
- [ ] **Step 2:** Commit `docs: setup guide`.
