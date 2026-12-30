# 오늘의 밥집 — 0원 웹 MVP

지금 있는 곳 근처에서 **상황(일반맛집 · 데이트 · 회식)과 주차·전화 예약 조건에 맞는 밥집 한 곳**을 뽑아 주는 모바일 퍼스트 웹앱입니다.

- 카카오 JS 키가 **없으면** → 상단 `체험 모드` 배지와 함께 내장 **체험용 샘플**로 모든 기능(필터·뽑기·주차장·평점 리뷰)이 바로 동작합니다.
- 카카오 JS 키를 **넣으면** → 카카오맵 Web JS SDK `services.Places`를 **실시간으로만** 호출해 실제 주변 장소를 뽑습니다. (API 응답 영구 저장·캐싱 없음)

### v2 추가 기능

1. **`1초 공유` 버튼** (결과 카드) — `navigator.share` 우선 → 미지원/실패 시 클립보드 복사 + 토스트. 체험 모드 문구에는 `[체험 샘플]` 표시. 실행 시 하루 1회/가게당 **+10P**.
2. **`이건 빼고 뽑기` 제외 필터** (복수 선택) — `술집 빼기` · `카페·디저트 빼기` · `분식·패스트푸드 빼기` · `중식 빼기` (카카오 `category_name`/`category_group_code` 및 샘플 장르·키워드 기반).
3. **`방금 뽑은 곳` (세션 전용 히스토리)** — 현재 탭 `sessionStorage`에만 최대 5곳 임시 보관, 창을 닫으면 자동 삭제. 항목을 탭하면 바로 다시 확인.
4. **체험·MVP용 포인트 (`babjip.points.v1`)** — 전화 예약·카카오맵/리뷰 보기 +5P, 1초 공유 +10P, 별점·한줄 메모 저장 +15P (같은 날 같은 가게는 같은 행동 1회만). **20P = 추가 뽑기 1회** (포인트 박스의 `20P로 1회 더 뽑기` 버튼). 현금화 불가.
5. **`[예약 후기]` 구분** — `전화 예약`·`카카오맵·리뷰 보기`를 눌렀던 가게에서 남긴 리뷰는 `[예약 후기]` 배지로 표시(리뷰 폼의 `예약 방문` 칩으로 수동 선택 가능). 실제 예약·영수증 인증이 아닌 **"예약 버튼 이용 후기 · 자동 검증 전"** 안내를 함께 표기합니다.

### v3 추가 기능

1. **영업시간 안내 강화** — 결과 카드의 지도 버튼을 `영업시간·리뷰 보기 (카카오맵)`으로 바꾸고, 바로 아래에 한 줄 안내(`카카오 API는 영업시간을 주지 않아 방문 전 확인해 주세요`)를 붙였습니다.
2. **`지금 닫혀 있어요 · 오늘 제외` 버튼** — 누르면 가게 ID와 오늘 날짜(`YYYY-MM-DD`)만 `localStorage`(`babjip.closedToday.v1`)에 저장하고(카카오 응답 원문 저장 없음) `오늘 목록에서 뺐어요 · 내일 자동 복구` 토스트 후 **뽑기 횟수 차감 없이** 바로 다른 곳 1곳으로 교체합니다.
   - 모든 뽑기(일반 / 20P / 다른 곳 뽑기)에서 오늘 제외한 가게 ID는 후보에서 빠지고, **날짜가 바뀌면 자동 초기화**됩니다.
   - 조건 패널에 `오늘 닫힌 곳 N곳 제외됨 · 복구` 링크가 뜨고(누르면 즉시 초기화), `체험 데이터 초기화` 시에도 함께 지워집니다.

### v4 변경 (2026-12-30)

1. **PWA (`홈 화면에 추가`)** — `manifest.webmanifest`, `sw.js`, 아이콘 PNG 3종(`icon-192.png`, `icon-512.png`, `apple-touch-icon.png` 180×180 · 따뜻한 코랄·크림 톤 밥그릇+지도핀)을 추가했습니다.
   - 푸터의 점선 알약 버튼 **`홈 화면에 추가`**: Android/Chrome 은 `beforeinstallprompt` 설치 프롬프트를 띄우고, iOS Safari 는 `공유 버튼 → 홈 화면에 추가` 한 줄 안내 토스트를 보여 줍니다. 이미 홈 화면 앱(standalone)으로 열고 있으면 버튼을 숨깁니다.
   - `sw.js` 는 **정적 껍데기 파일만** 캐시합니다: `index.html`, `style.css`, `app.js`, `config.js`, `manifest.webmanifest`, 아이콘 PNG 3종(캐시 이름 `babjip-shell-v4`). 온라인이면 네트워크 우선(항상 최신), 네트워크가 안 될 때만 캐시로 대체합니다.
   - **카카오 API(`dapi.kakao.com`, `map.kakao.com` 등)와 모든 외부(교차 출처) 요청은 서비스워커가 가로채지도, 캐시하지도 않습니다** — 브라우저가 평소처럼 실시간 네트워크로 보냅니다(카카오 로컬 API 약관 준수).
2. **구독 안내 모달 제거 · 뽑기 무제한 무료** — 서유님 결정(2026-12-30 “구독버튼을 빼는게 나을거같아”)으로 4번째 뽑기 구독·팔로우 안내 모달과 버튼을 앱에서 완전히 제거했습니다. `config.js` 의 `FREE_ROLLS_BEFORE_PROMPT: 0`, `SUBSCRIBE_URL: ""` 으로 4번째·5번째·그 이후 뽑기도 아무 안내 없이 바로 뽑힙니다. 포인트·`1초 공유`·제외 필터·`지금 닫혀 있어요 · 오늘 제외`·`[예약 후기]`·`방금 뽑은 곳` 은 그대로입니다.

## 파일 구성

| 파일 | 역할 |
| --- | --- |
| `index.html` | 화면 마크업 (모바일 퍼스트) · manifest/아이콘/테마 메타 · 푸터 `홈 화면에 추가` 버튼 |
| `style.css` | 반응형 스타일 · 라이트/다크 테마 |
| `app.js` | 위치·필터·뽑기·주차장·리뷰·포인트·닫힌 곳 제외·PWA(서비스워커 등록·설치 버튼) 로직 |
| `config.js` | **설정 3개만** 이 파일에서 관리 (`KAKAO_JS_KEY`, `SUBSCRIBE_URL`, `FREE_ROLLS_BEFORE_PROMPT`) |
| `manifest.webmanifest` | PWA 매니페스트 (`name`/`short_name`: 오늘의 밥집, `start_url`/`scope`: `./`, `display`: `standalone`, `theme_color`/`background_color`: `#faf7f1`) |
| `sw.js` | 서비스워커 — 정적 껍데기 8개 파일만 캐시(network-first), 외부 요청은 통과만 |
| `icon-192.png` · `icon-512.png` · `apple-touch-icon.png` | 앱 아이콘(192×192 · 512×512 · 180×180, 글자 없는 도형이라 깨짐 없음) |
| `README.md` | 이 문서 |

---

## 1. 1분 로컬 미리보기

```bash
cd 오늘의밥집_웹MVP
python3 -m http.server 8000
```

브라우저에서 `http://localhost:8000` 접속 → 바로 **체험 모드**로 동작합니다.

> `file://`로 index.html을 바로 여는 것보다 `localhost`(또는 배포 주소)로 여는 걸 권장해요. 위치 권한(`navigator.geolocation`)은 HTTPS 또는 `localhost`에서만 동작합니다.

체험 모드에서 할 수 있는 것:

- 반경 `300m / 500m / 1km / 2km` (기본 `500m`)
- 상황 `전체 / 일반맛집 / 데이트 / 회식` (복수 선택) · `주차 가까운 곳` · `전화 예약 가능` 토글 · 음식 장르 칩
- `한 곳 뽑아줘!` → **위치 요청은 이 버튼을 처음 눌렀을 때만** 뜹니다
- 체험 상권 선택: `자동(내 위치)` / `성수` / `을지로` / `강남` / `연남` / `광화문`
- 결과 카드: 상황 배지 · 거리 · 주소 · 전화 · **가까운 주차장(반경 300m)** · `영업시간·리뷰 보기 (카카오맵)`(+ 영업시간 안내 한 줄) · `전화 예약` · `길찾기` · `1초 공유` · `다른 곳 뽑기` · `지금 닫혀 있어요 · 오늘 제외`
- 별점(1~5점) + 상황 태그(`일반맛집 · 데이트 · 회식 · 주차 편함 · 예약 필수`) + `예약 방문` 칩 + 한줄 메모 저장/목록/삭제 (이 기기 `localStorage`) — 예약 버튼을 눌렀던 가게의 리뷰에는 `[예약 후기]` 배지
- 제외 필터 `이건 빼고 뽑기`(술집 · 카페·디저트 · 분식·패스트푸드 · 중식) 복수 선택
- 포인트 박스: 전화·지도 확인 +5P / 공유 +10P / 기록 저장 +15P → **20P로 1회 더 뽑기**
- 조건 패널: 오늘 닫힌 곳이 있으면 `오늘 닫힌 곳 N곳 제외됨 · 복구` 링크 표시(누르면 즉시 초기화)
- `방금 뽑은 곳 (최대 5곳 · 이 창 닫으면 삭제)` — 이 탭 `sessionStorage` 전용 히스토리
- 뽑기 횟수 제한·구독 안내 없음 — 4번째부터도 그냥 계속 뽑혀요 (`오늘 N번 뽑음`)
- 푸터의 **`홈 화면에 추가`** 버튼 — Android 는 설치 프롬프트, iOS Safari 는 `공유 버튼 → 홈 화면에 추가` 안내 토스트

---

## 2. 카카오 JS 키 발급 + 도메인 등록 (5분)

> 무료 쿼터: **장소 검색(키워드·카테고리) 하루 100,000건**, **지도 Web(JS) SDK 하루 300,000건**. 무료 쿼터는 개발자 계정에서 **첫 번째로 활성화한 앱 1개**에 적용돼요. 광고를 붙인 상업적 운영도 가능합니다(카카오 공식 안내 기준).

1. https://developers.kakao.com 접속 → 카카오 계정으로 로그인
2. **내 애플리케이션 → 애플리케이션 추가하기** → 앱 이름(예: `오늘의 밥집`) 입력 → 저장
3. 만든 앱 → **앱 키** → **JavaScript 키** 복사
4. 왼쪽 **플랫폼 → Web** → **Web 사이트 도메인** 등록
   - 로컬 테스트: `http://localhost:8000`
   - 배포 후: `https://<깃허브아이디>.github.io` (경로·슬래시 없이 도메인만)
5. `config.js`에 붙여넣기:

```js
window.APP_CONFIG = {
  KAKAO_JS_KEY: "발급받은 JavaScript 키",
  SUBSCRIBE_URL: "", // 사용 안 함(구독 안내 모달 제거)
  FREE_ROLLS_BEFORE_PROMPT: 0
};
```

6. 새로고침 → 상단 `체험 모드` 배지가 사라지고 실시간 검색으로 동작합니다.

**확인 포인트**

- `KAKAO_JS_KEY`는 **JavaScript 키**입니다(REST API 키 아님).
- `developers.kakao.com`의 Web 도메인에 지금 접속한 주소의 도메인이 없으면 SDK가 거부됩니다. 그럴 때는 화면에 오류 카드와 `체험 모드로 먼저 둘러보기` 버튼이 나와요.
- 이 앱은 `services` 라이브러리만 사용합니다(지도 화면 그리기는 하지 않음).
- 카카오 로컬 API 약관상 **응답 데이터 저장·캐싱은 금지**라서, 앱은 검색 결과를 어디에도 저장하지 않고 화면 표시 후 버립니다(새로 뽑을 때마다 새로 호출).

---

## 3. GitHub Pages 무료 배포 (1분)

### 방법 A — 웹에서 파일 업로드 (가장 쉬움)

1. https://github.com → **New repository** → 저장소 이름 예: `babjip` → **Public** → Create
2. 저장소 첫 화면의 **uploading an existing file** 클릭
3. 이 폴더의 `index.html`, `style.css`, `app.js`, `config.js`, `manifest.webmanifest`, `sw.js`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `README.md` 파일을 드래그해 업로드 → **Commit changes**
4. 저장소 **Settings → Pages** → Source: **Deploy from a branch** → Branch: **main** / **/(root)** → **Save**
5. 1~2분 뒤 `https://<깃허브아이디>.github.io/babjip/` 접속
6. 카카오 developers → 해당 앱 → **플랫폼 → Web**에 `https://<깃허브아이디>.github.io` 추가 (한 번만)

### 방법 B — 터미널(gh CLI)

```bash
cd 오늘의밥집_웹MVP
git init -b main
git add index.html style.css app.js config.js README.md
git commit -m "오늘의 밥집 MVP"
gh repo create babjip --public --source=. --push
# 그다음 GitHub 저장소 Settings → Pages → main / (root) → Save
```

> 배포 후에는 `https://<아이디>.github.io/babjip/` 주소를 **카카오 Web 도메인에 등록**해야 실시간 검색이 켜집니다.

---

## 4. 설정값 설명 (`config.js`)

| 키 | 설명 | 비워 두면 |
| --- | --- | --- |
| `KAKAO_JS_KEY` | 카카오 JavaScript 키 | 체험 모드(내장 체험용 샘플)로 동작 |
| `SUBSCRIBE_URL` | (사용 안 함) 구독 안내 모달 제거로 이제 어디에도 쓰지 않습니다. 빈 문자열로 둡니다. | — |
| `FREE_ROLLS_BEFORE_PROMPT` | 하루 무료 뽑기 횟수 — **0 = 제한 없음(현재 값)**. 0보다 큰 값을 넣어도 구독 안내 모달은 더 이상 뜨지 않습니다(기능 제거). 0이면 횟수 표시가 `오늘 N번 뽑음` 으로만 나옵니다. | — |

**뽑기 횟수 · 구독 안내 (v4)**

- 구독·팔로우 안내 모달과 버튼은 앱에서 **완전히 제거**했습니다(2026-12-30 서유님 결정). 몇 번을 뽑아도 안내 없이 바로 뽑힙니다.
- 뽑기 횟수는 날짜별로 `localStorage`(`babjip.rolls.v1`)에 기록되어 자정이 지나면 0부터 다시 셉니다(표시용 `오늘 N번 뽑음`).
- 포인트 박스의 `20P로 1회 더 뽑기` 버튼은 그대로: 포인트가 20P 이상이면 차감하고 1회 더 뽑습니다(성공했을 때만 차감).
- 체험 모드 안내 배너의 `체험 데이터 초기화`로 리뷰·오늘 뽑기 횟수·포인트·방금 뽑은 곳·오늘 닫힌 곳 제외를 지울 수 있어요.

---

## 5. 데이터 저장 구조 & 카카오 API 준수

- **저장 안 함**: 카카오 API 응답 원본을 영구 저장하거나 캐싱하지 않습니다 — 검색할 때마다 실시간 호출하고 화면 표시 후 버립니다.
- **저장함 (`localStorage`)**
  - `babjip.reviews.v1` = `{ "<가게ID>": [ { id, stars, tags, memo, reserved, createdAt } ] }`
    → 가게 ID(키)와 **사용자가 직접 입력한 값만** 저장 (`reserved: true`면 `[예약 후기]`)
  - `babjip.rolls.v1` = `{ date: "YYYY-MM-DD", count: N }` (오늘 뽑기 횟수)
  - `babjip.points.v1` = `{ balance, awards: { "YYYY-MM-DD": { contact:[가게ID], share:[가게ID], review:[가게ID] } }, contacted: { 가게ID: "YYYY-MM-DD" } }`
    → 체험·MVP용 포인트(현금화 불가). 가게 이름·주소 같은 응답 원문은 넣지 않고 **가게 ID만** 기록
  - `babjip.theme.v1` = `"light" | "dark"`
  - `babjip.closedToday.v1` = `{ date: "YYYY-MM-DD", ids: [ 가게ID, ... ] }` — `지금 닫혀 있어요 · 오늘 제외`로 오늘 제외한 **가게 ID와 날짜만** 저장. 날짜가 바뀌면 자동 초기화(실패 시 제거).
- **세션 저장 (`sessionStorage`) — 창을 닫으면 자동 삭제**
  - `babjip.recent.v1` — `방금 뽑은 곳` 최대 5건(가게명·거리·주차장 등 요약). **현재 탭에서만** 임시 보관하고 창을 닫으면 사라집니다. (카카오 응답을 영구 저장하지 않기 위한 조치)
  - (`babjip.grace.v1` 은 예전 구독 모달의 ‘이번만 계속 뽑기’ 표시로, 모달 제거 후에는 정리만 합니다)
- **서비스워커 캐시 (`Cache Storage`, `babjip-shell-v4`) — 정적 껍데기만**
  - 담기는 것: `index.html`, `style.css`, `app.js`, `config.js`, `manifest.webmanifest`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` 8개 파일뿐.
  - 담지 않는 것: 카카오맵/로컬 API(`dapi.kakao.com`, `map.kakao.com` 등), Pretendard CDN 폰트 등 **모든 외부 요청**과 껍데기 목록에 없는 요청. `sw.js` 의 `fetch` 핸들러는 교차 출처 요청에 `respondWith` 를 호출하지 않으므로 브라우저가 평소처럼 실시간으로 보냅니다.
  - 껍데기는 network-first: 온라인이면 매번 최신 파일을 받고 캐시를 갱신, 오프라인일 때만 캐시로 엽니다.
- 리뷰 칸 아래에 "지금은 이 기기에만 저장돼요 · 추후 공유 DB로 연결될 예정" 안내가 항상 보이고, `[예약 후기]`는 "예약 버튼 이용 후기 · 자동 검증 전"이라고 함께 안내합니다.

---

## 6. 추후 확장 — 전체 유저 리뷰 DB (Supabase / Firebase 무료 티어)

지금은 기기별 `localStorage`만 씁니다. 모든 방문자의 평점·태그·메모를 모으고 싶을 때는 **Supabase 무료 티어**(Postgres 500MB, API 무료 포함) 또는 **Firebase Firestore 무료(Spark)** 로 옮기면 됩니다. `place_id`만 연결 키로 쓰고, 카카오 응답 원본은 저장하지 않는 원칙은 그대로예요.

### 6-1. Supabase 예시 (약 10분)

1. https://supabase.com 가입 → **New project** (무료)
2. **SQL Editor**에서 아래 실행:

```sql
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  place_id text not null,          -- 카카오 장소 ID (또는 체험 모드 가게 ID)
  device_id uuid not null,         -- 익명 기기 ID (localStorage에 1회 생성)
  stars smallint not null check (stars between 1 and 5),
  tags text[] not null default '{}',
  memo text check (char_length(memo) <= 120),
  created_at timestamptz not null default now()
);
create index reviews_place_idx on public.reviews (place_id);

alter table public.reviews enable row level security;

-- 누구나 읽기 / 익명 쓰기(값 검증). 수정·삭제 정책은 열지 않음 → 스팸·욕설은 Supabase 대시보드에서 삭제
create policy "read all" on public.reviews for select using (true);
create policy "insert anon" on public.reviews for insert with check (
  stars between 1 and 5 and char_length(coalesce(memo,'')) <= 120
);
```

> `anon public` 키는 브라우저에 노출되는 공개 키라서, 위처럼 **RLS(행 수준 보안)** 를 켜 두는 게 필수입니다. 스팸이 생기면 대시보드에서 지우거나, Edge Function 등 서버 측에서 `device_id` 기준 rate limit(예: 1분에 1건)을 걸어 주세요.

3. **Project Settings → API**에서 `Project URL`과 `anon public` 키를 복사 → `config.js`에 추가:

```js
SUPABASE_URL: "https://xxxx.supabase.co",
SUPABASE_ANON_KEY: "eyJhbGciOi...",
```

4. `index.html`의 `</body>` 앞에 추가:

```html
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
```

5. `app.js`의 저장 함수 4개(`loadAllReviews`, `getPlaceReviews`, `addPlaceReview`, `removePlaceReview`)만 원격 호출로 바꿔 끼우면 됩니다. 예:

```js
// 예시: Supabase로 읽고 쓰기 (기존 함수 시그니처 유지)
const supa = window.supabase.createClient(APP_CONFIG.SUPABASE_URL, APP_CONFIG.SUPABASE_ANON_KEY);

function getOrCreateDeviceId() {
  let id = localStorage.getItem('babjip.device.v1');
  if (!id) { id = crypto.randomUUID(); localStorage.setItem('babjip.device.v1', id); }
  return id;
}

async function getPlaceReviews(placeId) {
  const { data } = await supa.from('reviews').select('*')
    .eq('place_id', placeId).order('created_at', { ascending: false }).limit(50);
  return (data || []).map(r => ({ id: r.id, stars: r.stars, tags: r.tags, memo: r.memo, createdAt: r.created_at }));
}

async function addPlaceReview(placeId, review) {
  const deviceId = getOrCreateDeviceId(); // localStorage에 1회 생성한 uuid
  const { error } = await supa.from('reviews').insert({
    place_id: placeId, device_id: deviceId,
    stars: review.stars, tags: review.tags, memo: review.memo
  });
  return !error;
}
```

(지금 코드는 `localStorage` 동기 함수라서, 원격으로 바꿀 때는 `renderReviewsFor`·저장 버튼 핸들러를 `async`로 바꿔 주면 됩니다.)

### 6-2. Firebase 예시 (요약)

- Firebase Console → 프로젝트 → **Firestore Database** 생성(무료 Spark) → 컬렉션 `reviews`에 문서 추가
- Security Rules: `allow read: if true; allow create: if request.resource.data.stars is int && request.resource.data.stars >= 1 && request.resource.data.stars <= 5; allow update, delete: if false;`
- 웹 SDK `firebase/firestore`의 `collection(db,'reviews')` + `where('placeId','==',id)`로 읽기, `addDoc`으로 쓰기

### 6-3. 확장할 때 함께 손보면 좋은 것

- **평균 별점·태그 집계**: 리뷰가 쌓이면 결과 카드에 "이웃 평균 4.2점 · 데이트 5회" 표시
- **`[예약 후기]` 영수증·예약 인증**: 지금은 `예약 방문` 칩(예약 버튼을 누른 가게는 자동 체크)만 있고 실제 예약·영수증 확인은 하지 않습니다(화면에도 "자동 검증 전"이라고 표시). 추후 예약 확인 문자·영수증 업로드/OCR 또는 제휴 예약 연동으로 `reserved`를 검증 상태(`verified`)로 바꾸면 됩니다.
- **신고/차단**: 익명 스팸 대비 최소한의 rate limit
- **카운터·공유**: "오늘 1,234명이 뽑았어요" 같은 지표(서버 카운트만, 카카오 응답 저장 X)
- **수익화**: 결과 카드 아래 광고/제휴 배너 또는 "숨은 리스트 저장"을 구독·팔로우 혜택으로 연결
- **PWA**: 완료(2026-12-30) — `manifest.webmanifest` + `sw.js` + 아이콘 3종. 추가 기능은 앱 알림(푸시)이나 바로가기(shortcuts) 정도가 남았습니다.

---

## 7. 참고 · 주의

- **평점·영업시간·예약 가능 여부**는 카카오 장소 API 기본 응답에 없습니다. 이 앱은 ① 사용자가 직접 남기는 평점·상황 태그 ② `PK6`(주차장) 실시간 조회 ③ 전화(`tel:`)·카카오맵/리뷰 링크 연결로 풀었습니다.
- **상황(일반맛집·데이트·회식)** 분류는 카카오에 해당 정보가 없어서 카테고리명·키워드 검색 결과 기반의 참고용 추림입니다(예: 양식·일식·카페·와인 → 데이트, 고기·술집·한정식 → 회식).
- 체험 모드의 가게 이름·전화번호(`02-000-xxxx`)·주차장·좌표는 모두 **가상의 체험용 샘플**입니다.
- 위치 권한을 거부하면 실시간 모드에서는 오류 카드로 안내하고, 체험 모드에서는 `성수` 상권 기준으로 대신 뽑아 줍니다.
