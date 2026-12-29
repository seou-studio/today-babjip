/* ==========================================================================
   오늘의 밥집 — app.js
   --------------------------------------------------------------------------
   · 위치(navigator.geolocation)는 "뽑기" 버튼을 눌렀을 때만 요청합니다.
   · 카카오 JS 키가 있으면 카카오맵 Web JS SDK services.Places 를
     매번 실시간으로 호출하고, 응답은 화면에 보여 주는 용도로만 씁니다.
     (응답 저장·캐싱 없음 — localStorage에도 남기지 않습니다)
   · localStorage 에는 ① 사용자가 직접 입력한 평점·태그·메모(가게 ID + 입력값)
     ② 오늘 뽑기 횟수 ③ 화면 테마 ④ 체험용 포인트(babjip.points.v1)·예약 버튼을 누른 가게 ID
     ⑤ '오늘 닫혀 있어요'로 오늘 제외한 가게 ID + 날짜(babjip.closedToday.v1, 날짜가 바뀌면 자동 초기화)만 저장합니다.
   · sessionStorage 에는 "방금 뽑은 곳" 최대 5건(babjip.recent.v1)을 이 창에서만 임시 보관하고,
     창을 닫으면 자동으로 사라집니다. (영구 저장 아님)
   · 카카오 JS 키가 비어 있으면 "체험 모드"로 내장 체험용 샘플 데이터를 사용합니다.
   ========================================================================== */
(function () {
  'use strict';

  // ------------------------------------------------------------------------
  // 설정
  // ------------------------------------------------------------------------
  const CONFIG = Object.assign(
    { KAKAO_JS_KEY: '', SUBSCRIBE_URL: '', FREE_ROLLS_BEFORE_PROMPT: 3 },
    window.APP_CONFIG || {}
  );

  const RADIUS_OPTIONS = [300, 500, 1000, 2000];
  const DEFAULT_RADIUS = 500;
  const PARKING_RADIUS = 300; // 뽑힌 식당 기준 가장 가까운 주차장을 찾는 반경(m)
  const MAX_FD6_PAGES = 3; // FD6(음식점) 실시간 조회 최대 페이지 (페이지당 15건)
  const MAX_CE7_PAGES = 2; // CE7(카페) 실시간 조회 최대 페이지
  const MAX_PARKING_PAGES = 2;

  const LS_KEYS = {
    theme: 'babjip.theme.v1',
    rolls: 'babjip.rolls.v1',
    reviews: 'babjip.reviews.v1',
    points: 'babjip.points.v1',
    closedToday: 'babjip.closedToday.v1'
  };
  const SS_KEYS = {
    grace: 'babjip.grace.v1',
    recent: 'babjip.recent.v1'
  };

  // 체험·MVP용 활동 포인트 규칙 (현금화 불가)
  const POINT_RULES = { contact: 5, share: 10, review: 15 };
  const POINT_ROLL_COST = 20; // 20P = 추가 뽑기 1회
  const RECENT_MAX = 5; // sessionStorage에만 보관하는 "방금 뽑은 곳" 최대 개수
  const CONTACTED_MAX = 200; // 예약·확인 버튼을 누른 가게 ID 기억 상한
  const CLOSED_MAX = 200; // 오늘 닫힌 곳으로 제외한 가게 ID 상한

  const EXCLUDE_RULES = {
    '술집': {
      cuisines: ['술집'],
      re: /술집|주점|호프|이자카야|포차|와인|펍|\bpub\b|맥주|칵테일|하이볼/i
    },
    '카페·디저트': {
      cuisines: ['카페·디저트'],
      re: /카페|디저트|제과|베이커리|커피|티하우스|아이스크림|와플|도넛|소금빵|티라미수/
    },
    '분식·패스트푸드': {
      cuisines: ['분식·패스트푸드'],
      re: /분식|패스트\s?푸드|김밥|떡볶이|만두|튀김|토스트|핫도그|버거|햄버거|피자|치킨|닭강정|라면|쫄면|도시락|어묵|오뎅/
    },
    '중식': {
      cuisines: ['중식'],
      re: /중식|중국|중화|마라|딤섬|짜장|짬뽕|탕수육/
    }
  };

  const SITUATION_KEYWORDS = {
    '데이트': ['데이트', '분위기 좋은 맛집'],
    '회식': ['회식', '고기집']
  };

  const DATE_CATEGORY_RE = /양식|일식|레스토랑|이탈리안|프렌치|스테이크|오마카세|초밥|스시|카페|디저트|와인|브런치|베이커리|파스타|비스트로|오스테리아|다이닝/;
  const GROUP_CATEGORY_RE = /육류|고기|숯불|구이|삼겹|갈비|참치|횟집|술집|주점|호프|이자카야|포차|한정식|해산물|보쌈|족발|전골|찜|곱창|막창|중식/;

  const REVIEW_TAGS = ['일반맛집', '데이트', '회식', '주차 편함', '예약 필수'];
  const STAR_WORDS = ['', '별로예요', '그저 그래요', '괜찮아요', '좋아요', '최고예요'];

  // ------------------------------------------------------------------------
  // 아이콘 (인라인 SVG)
  // ------------------------------------------------------------------------
  const ICON = {
    dice:
      '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><circle cx="8.6" cy="8.6" r="1.2" class="fill"/><circle cx="15.4" cy="15.4" r="1.2" class="fill"/><circle cx="12" cy="12" r="1.2" class="fill"/></svg>',
    map:
      '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-5.2-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.8 12 21 12 21Z"/><circle cx="12" cy="10.3" r="2.3"/></svg>',
    phone:
      '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3.8h2.6c.5 0 .9.3 1 .8l.7 2.7c.1.4 0 .8-.4 1l-1.6 1.1a11 11 0 0 0 5.7 5.7l1.1-1.6c.2-.4.6-.5 1-.4l2.7.7c.5.1.8.5.8 1v2.6c0 .7-.5 1.2-1.2 1.2C11.7 19 5 12.3 4.4 5 4.4 4.3 4.9 3.8 5.6 3.8Z"/></svg>',
    route:
      '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 19.5 20l-7.5-4-7.5 4L12 3.5Z"/></svg>',
    star:
      '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.8 2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8L12 3.8Z"/></svg>',
    starSm:
      '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.8 2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8L12 3.8Z"/></svg>',
    share:
      '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5.5" r="2.4"/><circle cx="6" cy="12" r="2.4"/><circle cx="18" cy="18.5" r="2.4"/><path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1"/></svg>',
    arrow:
      '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>',
    clock:
      '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.1 1.9"/></svg>'
  };

  // ------------------------------------------------------------------------
  // 체험 모드 내장 샘플 데이터
  //   ※ 실제 가게 정보가 아닌 "체험용 샘플"입니다. 실제 위치·영업·주차·전화 정보 아님.
  //   dx, dy: 상권 중심으로부터의 동/북쪽 거리(미터)
  // ------------------------------------------------------------------------
  const DEMO_DISTRICTS = [
    { id: 'seongsu', name: '성수', lat: 37.5446, lng: 127.0559 },
    { id: 'euljiro', name: '을지로', lat: 37.5662, lng: 126.9910 },
    { id: 'gangnam', name: '강남', lat: 37.4979, lng: 127.0276 },
    { id: 'yeonnam', name: '연남', lat: 37.5607, lng: 126.9257 },
    { id: 'gwanghwamun', name: '광화문', lat: 37.5716, lng: 126.9769 }
  ];

  const DEMO_PLACES = [
    // 성수
    { id: 'demo-ss-1', district: 'seongsu', name: '성수 골목 손칼국수', cuisine: '한식', situations: ['일반맛집'], phone: '02-000-1001', dx: -40, dy: 60 },
    { id: 'demo-ss-2', district: 'seongsu', name: '연무장길 파스타 하우스', cuisine: '양식', situations: ['데이트'], phone: '02-000-1002', dx: 90, dy: 110 },
    { id: 'demo-ss-3', district: 'seongsu', name: '뚝섬 숯불고기상회', cuisine: '한식', situations: ['회식'], phone: '02-000-1003', dx: -150, dy: -60 },
    { id: 'demo-ss-4', district: 'seongsu', name: '성수 소금빵 연구소', cuisine: '카페·디저트', situations: ['데이트'], phone: '', dx: 30, dy: -80 },
    { id: 'demo-ss-5', district: 'seongsu', name: '창고길 이자카야', cuisine: '술집', situations: ['회식', '데이트'], phone: '02-000-1005', dx: 190, dy: -40 },
    { id: 'demo-ss-6', district: 'seongsu', name: '성수 초밥 오마카세', cuisine: '일식', situations: ['데이트'], phone: '02-000-1006', dx: -230, dy: 160 },
    { id: 'demo-ss-7', district: 'seongsu', name: '뚝섬 마라·딤섬', cuisine: '중식', situations: ['일반맛집', '회식'], phone: '02-000-1007', dx: 60, dy: 260 },
    { id: 'demo-ss-8', district: 'seongsu', name: '성수 김밥 분식', cuisine: '분식·패스트푸드', situations: ['일반맛집'], phone: '02-000-1008', dx: 110, dy: 70 },
    // 을지로
    { id: 'demo-ej-1', district: 'euljiro', name: '을지로 노가리 골목집', cuisine: '술집', situations: ['회식'], phone: '02-000-2001', dx: -60, dy: 50 },
    { id: 'demo-ej-2', district: 'euljiro', name: '방산시장 손칼국수집', cuisine: '한식', situations: ['일반맛집'], phone: '', dx: 100, dy: -70 },
    { id: 'demo-ej-3', district: 'euljiro', name: '을지로 양식당 오븐', cuisine: '양식', situations: ['데이트'], phone: '02-000-2003', dx: -120, dy: -110 },
    { id: 'demo-ej-4', district: 'euljiro', name: '인현시장 중화요리', cuisine: '중식', situations: ['일반맛집', '회식'], phone: '02-000-2004', dx: 70, dy: 150 },
    { id: 'demo-ej-5', district: 'euljiro', name: '을지로 커피 로스터리', cuisine: '카페·디저트', situations: ['데이트'], phone: '', dx: -30, dy: -90 },
    { id: 'demo-ej-6', district: 'euljiro', name: '충무로 초밥집', cuisine: '일식', situations: ['데이트'], phone: '02-000-2006', dx: 280, dy: 200 },
    { id: 'demo-ej-7', district: 'euljiro', name: '을지로 떡볶이 분식', cuisine: '분식·패스트푸드', situations: ['일반맛집'], phone: '', dx: 20, dy: -40 },
    // 강남
    { id: 'demo-gn-1', district: 'gangnam', name: '역삼 숯불 갈비집', cuisine: '한식', situations: ['회식'], phone: '02-000-3001', dx: 40, dy: -60 },
    { id: 'demo-gn-2', district: 'gangnam', name: '신사 스시 카운터', cuisine: '일식', situations: ['데이트'], phone: '02-000-3002', dx: -110, dy: 80 },
    { id: 'demo-gn-3', district: 'gangnam', name: '강남 파스타 오스테리아', cuisine: '양식', situations: ['데이트'], phone: '02-000-3003', dx: 120, dy: 90 },
    { id: 'demo-gn-4', district: 'gangnam', name: '테헤란로 중식당', cuisine: '중식', situations: ['회식'], phone: '02-000-3004', dx: -70, dy: -140 },
    { id: 'demo-gn-5', district: 'gangnam', name: '가로수길 디저트 살롱', cuisine: '카페·디저트', situations: ['데이트'], phone: '', dx: 60, dy: 30 },
    { id: 'demo-gn-6', district: 'gangnam', name: '강남 한정식', cuisine: '한식', situations: ['회식', '데이트'], phone: '02-000-3006', dx: 300, dy: -220 },
    { id: 'demo-gn-7', district: 'gangnam', name: '역삼 호프집', cuisine: '술집', situations: ['회식'], phone: '02-000-3007', dx: -180, dy: -40 },
    { id: 'demo-gn-8', district: 'gangnam', name: '강남 버거·감자 스탠드', cuisine: '분식·패스트푸드', situations: ['일반맛집'], phone: '02-000-3008', dx: -30, dy: 70 },
    // 연남
    { id: 'demo-yn-1', district: 'yeonnam', name: '연남 골목 우동집', cuisine: '일식', situations: ['일반맛집'], phone: '', dx: 50, dy: 40 },
    { id: 'demo-yn-2', district: 'yeonnam', name: '동진시장 만두집', cuisine: '한식', situations: ['일반맛집'], phone: '02-000-4002', dx: -80, dy: -60 },
    { id: 'demo-yn-3', district: 'yeonnam', name: '연남 와인 비스트로', cuisine: '양식', situations: ['데이트'], phone: '02-000-4003', dx: 110, dy: -70 },
    { id: 'demo-yn-4', district: 'yeonnam', name: '경의선 숲길 호프집', cuisine: '술집', situations: ['회식'], phone: '02-000-4004', dx: -40, dy: 150 },
    { id: 'demo-yn-5', district: 'yeonnam', name: '연남 티라미수 카페', cuisine: '카페·디저트', situations: ['데이트'], phone: '', dx: -120, dy: 40 },
    { id: 'demo-yn-6', district: 'yeonnam', name: '연남 중화반점', cuisine: '중식', situations: ['일반맛집'], phone: '02-000-4006', dx: 360, dy: 250 },
    { id: 'demo-yn-7', district: 'yeonnam', name: '연남 오마카세', cuisine: '일식', situations: ['데이트'], phone: '02-000-4007', dx: -230, dy: 180 },
    { id: 'demo-yn-8', district: 'yeonnam', name: '연남 토스트 하우스', cuisine: '분식·패스트푸드', situations: ['일반맛집'], phone: '02-000-4008', dx: 70, dy: 80 },
    // 광화문
    { id: 'demo-gw-1', district: 'gwanghwamun', name: '광화문 보리밥집', cuisine: '한식', situations: ['일반맛집'], phone: '02-000-5001', dx: 40, dy: 60 },
    { id: 'demo-gw-2', district: 'gwanghwamun', name: '종로 노포 설렁탕', cuisine: '한식', situations: ['일반맛집', '회식'], phone: '02-000-5002', dx: -90, dy: 40 },
    { id: 'demo-gw-3', district: 'gwanghwamun', name: '충무로 만두·마라', cuisine: '중식', situations: ['일반맛집'], phone: '02-000-5003', dx: 100, dy: -80 },
    { id: 'demo-gw-4', district: 'gwanghwamun', name: '광화문 일식 정식', cuisine: '일식', situations: ['회식', '데이트'], phone: '02-000-5004', dx: -120, dy: -100 },
    { id: 'demo-gw-5', district: 'gwanghwamun', name: '청계천 와인바', cuisine: '술집', situations: ['데이트'], phone: '02-000-5005', dx: 60, dy: -150 },
    { id: 'demo-gw-6', district: 'gwanghwamun', name: '광화문 티하우스', cuisine: '카페·디저트', situations: ['데이트'], phone: '', dx: -50, dy: 130 },
    { id: 'demo-gw-7', district: 'gwanghwamun', name: '서촌 파스타', cuisine: '양식', situations: ['데이트'], phone: '02-000-5007', dx: -210, dy: 220 },
    { id: 'demo-gw-8', district: 'gwanghwamun', name: '광화문 숯불구이', cuisine: '한식', situations: ['회식'], phone: '02-000-5008', dx: 260, dy: 230 },
    { id: 'demo-gw-9', district: 'gwanghwamun', name: '광화문 김밥·라면', cuisine: '분식·패스트푸드', situations: ['일반맛집'], phone: '', dx: -60, dy: -70 }
  ];

  const DEMO_PARKINGS = [
    { id: 'demo-pk-ss-1', district: 'seongsu', name: '성수동 공영주차장 (샘플)', dx: 40, dy: 20 },
    { id: 'demo-pk-ss-2', district: 'seongsu', name: '연무장길 주차장 (샘플)', dx: 150, dy: 130 },
    { id: 'demo-pk-ej-1', district: 'euljiro', name: '방산 공영주차장 (샘플)', dx: 90, dy: -40 },
    { id: 'demo-pk-ej-2', district: 'euljiro', name: '을지로 지하주차장 (샘플)', dx: -90, dy: 60 },
    { id: 'demo-pk-gn-1', district: 'gangnam', name: '강남역 공영주차장 (샘플)', dx: 20, dy: 10 },
    { id: 'demo-pk-gn-2', district: 'gangnam', name: '신사동 주차장 (샘플)', dx: -100, dy: 60 },
    { id: 'demo-pk-yn-1', district: 'yeonnam', name: '연남동 공영주차장 (샘플)', dx: 30, dy: 10 },
    { id: 'demo-pk-yn-2', district: 'yeonnam', name: '동진시장 주차장 (샘플)', dx: -60, dy: -20 },
    { id: 'demo-pk-gw-1', district: 'gwanghwamun', name: '광화문 공영주차장 (샘플)', dx: 30, dy: 20 },
    { id: 'demo-pk-gw-2', district: 'gwanghwamun', name: '세종로 주차장 (샘플)', dx: -70, dy: -40 }
  ];

  // ------------------------------------------------------------------------
  // 상태
  // ------------------------------------------------------------------------
  const state = {
    radius: DEFAULT_RADIUS,
    situations: new Set(), // 비어 있으면 "전체"
    excludes: new Set(), // "이건 빼고 뽑기" 제외 조건 (복수 선택)
    onlyParking: false,
    onlyPhone: false,
    cuisine: '아무거나',
    geo: null, // { lat, lng } — 메모리에만 유지
    geoError: null, // 문자열 메시지
    demoDistrict: 'auto',
    lastPickId: null,
    rolling: false,
    forceDemo: false, // 키가 있어도 SDK 오류 시 체험 모드로 전환
    lastResult: null,
    pendingExcludeLast: false
  };

  const reviewDraft = { placeId: null, stars: 0, tags: new Set(), reserved: false };

  // DOM
  const $ = (id) => document.getElementById(id);
  let el = {};

  // ------------------------------------------------------------------------
  // 유틸
  // ------------------------------------------------------------------------
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function haversine(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatDistance(m) {
    const n = Number(m) || 0;
    if (n < 1000) return Math.max(1, Math.round(n)) + 'm';
    const km = n / 1000;
    return km.toFixed(km >= 10 ? 0 : 1) + 'km';
  }

  function walkMinutes(m) {
    return Math.max(1, Math.round((Number(m) || 0) / 75));
  }

  function formatRadius(r) {
    return r >= 1000 ? r / 1000 + 'km' : r + 'm';
  }

  function nextRadius(r) {
    const idx = RADIUS_OPTIONS.indexOf(r);
    if (idx === -1) return RADIUS_OPTIONS[RADIUS_OPTIONS.length - 1];
    return RADIUS_OPTIONS[Math.min(idx + 1, RADIUS_OPTIONS.length - 1)];
  }

  function todayKey() {
    const d = new Date();
    return (
      d.getFullYear() +
      '-' +
      String(d.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(d.getDate()).padStart(2, '0')
    );
  }

  function formatDate(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const now = new Date();
    const mm = d.getMonth() + 1;
    const dd = d.getDate();
    if (d.getFullYear() === now.getFullYear()) return mm + '.' + dd + '.';
    return String(d.getFullYear()).slice(2) + '.' + mm + '.' + dd + '.';
  }

  function kakaoMapViewUrl(name, lat, lng) {
    return 'https://map.kakao.com/link/map/' + encodeURIComponent(name) + ',' + lat + ',' + lng;
  }

  function kakaoRouteUrl(name, lat, lng) {
    return 'https://map.kakao.com/link/to/' + encodeURIComponent(name) + ',' + lat + ',' + lng;
  }

  function offsetCoord(lat, lng, dx, dy) {
    const dLat = dy / 111320;
    const dLng = dx / (111320 * Math.cos((lat * Math.PI) / 180));
    return { lat: lat + dLat, lng: lng + dLng };
  }

  // ------------------------------------------------------------------------
  // localStorage / sessionStorage
  // ------------------------------------------------------------------------
  function safeGet(storage, key) {
    try {
      return storage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function safeSet(storage, key, value) {
    try {
      storage.setItem(key, value);
      return true;
    } catch (e) {
      return false;
    }
  }

  function getRollState() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_KEYS.rolls) || 'null');
      if (raw && raw.date === todayKey() && typeof raw.count === 'number' && raw.count >= 0) {
        return { date: raw.date, count: raw.count };
      }
    } catch (e) {
      /* 무시 */
    }
    return { date: todayKey(), count: 0 };
  }

  function incrementRollsToday() {
    const s = getRollState();
    s.count += 1;
    safeSet(localStorage, LS_KEYS.rolls, JSON.stringify(s));
    return s.count;
  }

  function loadAllReviews() {
    try {
      const parsed = JSON.parse(localStorage.getItem(LS_KEYS.reviews) || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function storeAllReviews(all) {
    if (safeSet(localStorage, LS_KEYS.reviews, JSON.stringify(all))) return true;
    toast('저장 공간이 부족해 기록을 저장하지 못했어요');
    return false;
  }

  function getPlaceReviews(placeId) {
    const all = loadAllReviews();
    return Array.isArray(all[placeId]) ? all[placeId] : [];
  }

  // 저장하는 값: 가게 ID(=키) + 사용자가 직접 입력한 값만
  // { id, stars, tags, memo, createdAt }  (카카오 API 응답값은 저장하지 않음)
  function addPlaceReview(placeId, review) {
    const all = loadAllReviews();
    const list = Array.isArray(all[placeId]) ? all[placeId] : [];
    list.push(review);
    all[placeId] = list;
    return storeAllReviews(all);
  }

  function removePlaceReview(placeId, reviewId) {
    const all = loadAllReviews();
    const list = Array.isArray(all[placeId]) ? all[placeId] : [];
    all[placeId] = list.filter((r) => r.id !== reviewId);
    if (!all[placeId].length) delete all[placeId];
    return storeAllReviews(all);
  }

  // ------------------------------------------------------------------------
  // 포인트 (체험·MVP용 · localStorage babjip.points.v1 · 현금화 불가)
  //   구조: { balance, awards: { "YYYY-MM-DD": { contact:[id], share:[id], review:[id] } }, contacted: { id: "YYYY-MM-DD" } }
  //   같은 날 · 같은 가게에는 같은 행동 포인트를 한 번만 줍니다.
  // ------------------------------------------------------------------------
  function getPointsState() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_KEYS.points) || 'null');
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        const awards =
          raw.awards && typeof raw.awards === 'object' && !Array.isArray(raw.awards) ? raw.awards : {};
        const contacted =
          raw.contacted && typeof raw.contacted === 'object' && !Array.isArray(raw.contacted)
            ? raw.contacted
            : {};
        return {
          balance: Math.max(0, Math.floor(Number(raw.balance) || 0)),
          awards: awards,
          contacted: contacted
        };
      }
    } catch (e) {
      /* 무시 */
    }
    return { balance: 0, awards: {}, contacted: {} };
  }

  function savePointsState(s) {
    const today = todayKey();
    const awards = {};
    awards[today] =
      s.awards && s.awards[today] && typeof s.awards[today] === 'object' ? s.awards[today] : {};
    const contacted = {};
    Object.keys(s.contacted || {}).forEach((id) => {
      contacted[id] = s.contacted[id];
    });
    const ids = Object.keys(contacted);
    if (ids.length > CONTACTED_MAX) {
      ids.sort((a, b) => String(contacted[a]).localeCompare(String(contacted[b])));
      ids.slice(0, ids.length - CONTACTED_MAX).forEach((id) => delete contacted[id]);
    }
    return safeSet(
      localStorage,
      LS_KEYS.points,
      JSON.stringify({ balance: s.balance, awards: awards, contacted: contacted })
    );
  }

  function hasContacted(placeId) {
    return !!getPointsState().contacted[String(placeId)];
  }

  function awardPoints(bucket, placeId) {
    const value = POINT_RULES[bucket] || 0;
    const s = getPointsState();
    if (!value) return { added: 0, balance: s.balance, duplicate: false };
    const today = todayKey();
    const day =
      s.awards[today] && typeof s.awards[today] === 'object' ? Object.assign({}, s.awards[today]) : {};
    const list = Array.isArray(day[bucket]) ? day[bucket].slice() : [];
    const id = String(placeId);
    if (list.indexOf(id) !== -1) {
      return { added: 0, balance: s.balance, duplicate: true };
    }
    list.push(id);
    day[bucket] = list;
    s.awards = {};
    s.awards[today] = day;
    if (bucket === 'contact') s.contacted[id] = today;
    s.balance += value;
    savePointsState(s);
    renderPoints();
    return { added: value, balance: s.balance, duplicate: false };
  }

  function spendPoints(cost) {
    const s = getPointsState();
    if (s.balance < cost) return false;
    s.balance -= cost;
    savePointsState(s);
    renderPoints();
    return true;
  }

  function renderPoints() {
    if (!el.pointsValue) return;
    const bal = getPointsState().balance;
    const can = bal >= POINT_ROLL_COST;
    el.pointsValue.textContent = bal + 'P';
    el.pointsRollBtn.disabled = !can;
    el.pointsRollBtn.textContent = '20P로 1회 더 뽑기';
    el.pointsRollBtn.setAttribute(
      'aria-label',
      '20P로 1회 더 뽑기 (보유 ' + bal + 'P' + (can ? '' : ', 포인트 부족') + ')'
    );
    if (el.modalPoints) {
      el.modalPoints.disabled = !can;
      el.modalPoints.textContent = '20P로 1회 더 뽑기 (보유 ' + bal + 'P)';
    }
    if (el.modalPointsNote) {
      el.modalPointsNote.textContent = can
        ? '보유 ' + bal + 'P · 포인트는 이 기기 기준 체험·MVP용이며 현금화 불가'
        : '보유 ' + bal + 'P · 포인트는 이 기기 기준 체험·MVP용이며 현금화 불가 · 전화·지도 확인 +5P / 공유 +10P / 기록 저장 +15P로 20P를 모아 보세요';
    }
  }

  // ------------------------------------------------------------------------
  // 오늘 닫힌 곳 제외 (localStorage babjip.closedToday.v1 · 가게 ID + 날짜만 저장)
  //   구조: { date: "YYYY-MM-DD", ids: ["<가게ID>", ...] }
  //   날짜가 바뀌면 자동으로 초기화됩니다. (카카오 API 응답 원문은 저장하지 않음)
  // ------------------------------------------------------------------------
  function getClosedToday() {
    const today = todayKey();
    try {
      const raw = JSON.parse(localStorage.getItem(LS_KEYS.closedToday) || 'null');
      if (raw && raw.date === today && Array.isArray(raw.ids)) {
        const ids = [];
        raw.ids.forEach((id) => {
          const s = String(id);
          if (s && ids.indexOf(s) === -1 && ids.length < CLOSED_MAX) ids.push(s);
        });
        return { date: today, ids: ids };
      }
      if (raw) localStorage.removeItem(LS_KEYS.closedToday); // 날짜가 바뀌었거나 형식이 다르면 자동 초기화
    } catch (e) {
      /* 무시 */
    }
    return { date: today, ids: [] };
  }

  function saveClosedToday(ids) {
    const uniq = [];
    (ids || []).forEach((id) => {
      const s = String(id);
      if (s && uniq.indexOf(s) === -1 && uniq.length < CLOSED_MAX) uniq.push(s);
    });
    return safeSet(
      localStorage,
      LS_KEYS.closedToday,
      JSON.stringify({ date: todayKey(), ids: uniq })
    );
  }

  function addClosedToday(placeId) {
    const cur = getClosedToday();
    cur.ids.push(String(placeId));
    saveClosedToday(cur.ids);
    return getClosedToday().ids.length;
  }

  function clearClosedToday() {
    try {
      localStorage.removeItem(LS_KEYS.closedToday);
    } catch (e) {
      /* 무시 */
    }
  }

  function renderClosedToday() {
    if (!el.closedTodayRow || !el.closedTodayReset) return;
    const n = getClosedToday().ids.length;
    el.closedTodayRow.hidden = n === 0;
    el.closedTodayReset.textContent = '오늘 닫힌 곳 ' + n + '곳 제외됨 · 복구';
    el.closedTodayReset.setAttribute(
      'aria-label',
      '오늘 닫힌 곳 ' + n + '곳 제외됨. 눌러서 모두 복구하기'
    );
  }

  function resetClosedToday(notify) {
    clearClosedToday();
    renderClosedToday();
    if (notify) toast('오늘 닫힌 곳을 모두 복구했어요');
  }

  // ------------------------------------------------------------------------
  // 방금 뽑은 곳 (현재 탭 sessionStorage에만 최대 5건 · 창 닫으면 자동 삭제)
  // ------------------------------------------------------------------------
  function loadRecent() {
    try {
      const raw = JSON.parse(sessionStorage.getItem(SS_KEYS.recent) || '[]');
      if (Array.isArray(raw)) {
        return raw.filter((it) => it && typeof it === 'object' && it.id && it.name).slice(0, RECENT_MAX);
      }
    } catch (e) {
      /* 무시 */
    }
    return [];
  }

  function saveRecent(list) {
    return safeSet(sessionStorage, SS_KEYS.recent, JSON.stringify(list.slice(0, RECENT_MAX)));
  }

  function serializePick(result) {
    const p = result.place;
    const pk = result.parking;
    return {
      id: String(p.id),
      name: p.name || '',
      cuisine: p.cuisine || '음식점',
      isCafe: !!p.isCafe,
      categoryName: p.categoryName || '',
      phone: p.phone || '',
      address: p.address || '',
      lat: Number(p.lat),
      lng: Number(p.lng),
      placeUrl: p.placeUrl || '',
      demo: !!p.demo,
      situations: Array.isArray(p.situations) ? p.situations.slice() : [],
      matchedSituations: Array.isArray(p.matchedSituations) ? p.matchedSituations.slice() : [],
      parking: pk
        ? {
            name: pk.name || '',
            distance: Number(pk.distance) || 0,
            address: pk.address || '',
            url: pk.url || '',
            demo: !!pk.demo
          }
        : null,
      centerLabel: result.centerLabel || '',
      note: result.note || '',
      distanceM: Number(result.distanceM) || 0,
      pickedAt: Date.now()
    };
  }

  function entryToResult(entry) {
    return {
      ok: true,
      place: {
        id: entry.id,
        name: entry.name,
        cuisine: entry.cuisine,
        isCafe: !!entry.isCafe,
        categoryName: entry.categoryName,
        phone: entry.phone,
        address: entry.address,
        lat: entry.lat,
        lng: entry.lng,
        placeUrl: entry.placeUrl,
        demo: !!entry.demo,
        situations: Array.isArray(entry.situations) ? entry.situations.slice() : [],
        matchedSituations: Array.isArray(entry.matchedSituations) ? entry.matchedSituations.slice() : [],
        hits: new Set()
      },
      parking: entry.parking ? Object.assign({}, entry.parking) : null,
      centerLabel: entry.centerLabel,
      note: entry.note,
      distanceM: entry.distanceM,
      candidateCount: 1,
      fromHistory: true
    };
  }

  function relativeTime(ts) {
    const t = Number(ts) || 0;
    const diff = Math.max(0, Date.now() - t);
    if (diff < 60 * 1000) return '방금';
    if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + '분 전';
    if (diff < 24 * 60 * 60 * 1000) return Math.floor(diff / 3600000) + '시간 전';
    const d = new Date(t);
    if (isNaN(d.getTime())) return '';
    return d.getMonth() + 1 + '.' + d.getDate() + '.';
  }

  function addRecentPick(result) {
    const entry = serializePick(result);
    const list = loadRecent().filter((it) => String(it.id) !== String(entry.id));
    list.unshift(entry);
    saveRecent(list);
  }

  function renderRecent() {
    if (!el.recentBox) return;
    const list = loadRecent();
    if (!list.length) {
      el.recentBox.hidden = true;
      el.recentList.innerHTML = '';
      el.recentCount.textContent = '';
      return;
    }
    el.recentBox.hidden = false;
    el.recentCount.textContent = list.length + '곳';
    const currentId = state.lastPickId == null ? null : String(state.lastPickId);
    el.recentList.innerHTML = list
      .map((it) => {
        const active = currentId === String(it.id);
        const meta =
          esc(it.cuisine || '음식점') +
          ' · 약 ' +
          esc(formatDistance(it.distanceM)) +
          (it.demo ? ' · 체험 샘플' : '') +
          ' · ' +
          esc(relativeTime(it.pickedAt));
        return (
          '<li><button type="button" class="recent-item' +
          (active ? ' is-active' : '') +
          '" data-recent="' +
          esc(it.id) +
          '">' +
          '<span class="recent-item-main">' +
          '<span class="recent-item-name">' +
          esc(it.name) +
          '</span>' +
          '<span class="recent-item-meta">' +
          meta +
          '</span>' +
          '</span>' +
          '<span class="recent-item-go">' +
          (active ? '보는 중' : '다시 보기') +
          '</span>' +
          '</button></li>'
        );
      })
      .join('');
  }

  function reopenRecent(placeId) {
    const list = loadRecent();
    let idx = -1;
    for (let i = 0; i < list.length; i++) {
      if (String(list[i].id) === String(placeId)) {
        idx = i;
        break;
      }
    }
    if (idx === -1) return;
    const entry = list.splice(idx, 1)[0];
    list.unshift(entry);
    saveRecent(list);

    state.lastPickId = entry.id;
    renderResult(entryToResult(entry));
    showState('result');
    renderRecent();
    try {
      el.resultCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      /* 무시 */
    }
  }

  // ------------------------------------------------------------------------
  // 제외 필터 / 공유 문구
  // ------------------------------------------------------------------------
  function isExcludedBy(place, key) {
    const rule = EXCLUDE_RULES[key];
    if (!rule) return false;
    if (place.demo) {
      if (rule.cuisines.indexOf(place.cuisine) !== -1) return true;
      return rule.re.test(place.name || '');
    }
    if (key === '카페·디저트' && place.isCafe) return true;
    return rule.re.test(place.categoryName || '');
  }

  function isPlaceExcluded(place, excludes) {
    if (!excludes || !excludes.size) return false;
    let excluded = false;
    excludes.forEach((key) => {
      if (!excluded && isExcludedBy(place, key)) excluded = true;
    });
    return excluded;
  }

  function buildShareText(result) {
    const p = result.place;
    const demo = !!p.demo;
    const link = p.placeUrl || kakaoMapViewUrl(p.name, Number(p.lat).toFixed(6), Number(p.lng).toFixed(6));
    let inner = '약 ' + formatDistance(result.distanceM);
    if (result.parking && result.parking.name) {
      inner += ' · 가까운 주차장: ' + result.parking.name + ' ' + formatDistance(result.parking.distance);
    }
    return '오늘 여기 어때? ' + (demo ? '[체험 샘플] ' : '') + p.name + ' (' + inner + ') — ' + link;
  }

  async function copyToClipboard(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {
      /* 아래 대체 방법 시도 */
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.left = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (e2) {
        ok = false;
      }
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  async function handleShare(place) {
    const result = state.lastResult;
    if (!result || !place) return;
    const text = buildShareText(result);
    let mode = '';
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: '오늘의 밥집', text: text });
        mode = 'share';
      } catch (err) {
        if (err && err.name === 'AbortError') {
          toast('공유를 취소했어요');
          return;
        }
        mode = ''; // 공유 실패 → 클립보드 복사로 대체
      }
    }
    if (!mode) {
      const copied = await copyToClipboard(text);
      if (!copied) {
        toast('공유 문구를 복사하지 못했어요. 잠시 후 다시 눌러 주세요');
        return;
      }
      mode = 'copy';
    }
    const award = awardPoints('share', place.id);
    if (award.added) {
      toast(
        (mode === 'share' ? '공유했어요' : '공유 문구를 복사했어요') +
          ' · 공유 +' + award.added + 'P (보유 ' + award.balance + 'P)'
      );
    } else {
      toast(
        (mode === 'share' ? '공유했어요' : '공유 문구를 복사했어요') +
          ' · 오늘 이 가게 공유 포인트는 이미 받았어요'
      );
    }
  }

  // ------------------------------------------------------------------------
  // 테마
  // ------------------------------------------------------------------------
  function initTheme() {
    const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    let saved = safeGet(localStorage, LS_KEYS.theme);
    if (saved !== 'dark' && saved !== 'light') saved = null;

    const apply = (theme) => {
      document.documentElement.dataset.theme = theme;
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', theme === 'dark' ? '#15110d' : '#faf7f1');
      el.themeToggle.setAttribute(
        'aria-label',
        theme === 'dark' ? '라이트 모드로 바꾸기' : '다크 모드로 바꾸기'
      );
    };

    apply(saved || (mq && mq.matches ? 'dark' : 'light'));

    if (mq) {
      const onChange = (e) => {
        if (!safeGet(localStorage, LS_KEYS.theme)) apply(e.matches ? 'dark' : 'light');
      };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }

    el.themeToggle.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      apply(next);
      safeSet(localStorage, LS_KEYS.theme, next);
    });
  }

  // ------------------------------------------------------------------------
  // 토스트
  // ------------------------------------------------------------------------
  let toastTimer = null;
  function toast(message) {
    if (!el.toast) return;
    el.toast.textContent = message;
    el.toast.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('is-show'), 2400);
  }

  // ------------------------------------------------------------------------
  // 모드 (체험 / 실시간)
  // ------------------------------------------------------------------------
  function hasKakaoKey() {
    return String(CONFIG.KAKAO_JS_KEY || '').trim().length > 0;
  }

  function isDemoActive() {
    return !hasKakaoKey() || state.forceDemo;
  }

  function syncModeUI() {
    const demo = isDemoActive();
    el.demoBadge.hidden = !demo;
    el.demoNotice.hidden = !demo;
    el.demoDistrictRow.hidden = !demo;
    updateLocationStatus();
  }

  function updateLocationStatus() {
    const rText = formatRadius(state.radius);
    let text;
    if (isDemoActive()) {
      if (state.demoDistrict !== 'auto') {
        const d = getDistrict(state.demoDistrict);
        text = "체험 상권 '" + (d ? d.name : '') + "' 기준 · 반경 " + rText;
      } else if (state.geo) {
        text = '현재 위치 기준 · 반경 ' + rText + ' (체험 샘플)';
      } else if (state.geoError) {
        text = '위치 확인 불가 · 뽑으면 체험 상권 "성수"로 진행해요';
      } else {
        text = '위치 확인 전 · 뽑기를 누르면 현재 위치를 여쭤봐요';
      }
    } else if (state.geo) {
      text = '현재 위치 기준 · 반경 ' + rText;
    } else if (state.geoError) {
      text = state.geoError;
    } else {
      text = '위치 확인 전 · 뽑기를 누르면 현재 위치를 여쭤봐요';
    }
    el.locationStatus.textContent = text;
  }

  function renderRollCount() {
    const count = getRollState().count;
    const free = Math.max(0, Number(CONFIG.FREE_ROLLS_BEFORE_PROMPT) || 0);
    let text;
    if (free === 0) {
      text = count === 0 ? '오늘 아직 안 뽑았어요' : '오늘 ' + count + '번 뽑음';
    } else if (count === 0) {
      text = '오늘 아직 안 뽑았어요 (무료 ' + free + '회)';
    } else if (count < free) {
      text = '오늘 ' + count + '번 뽑음 · 무료 ' + (free - count) + '번 남음';
    } else {
      text = '오늘 ' + count + '번 뽑음 · 무료 ' + free + '회 사용함';
    }
    el.rollCount.textContent = text;
  }

  // ------------------------------------------------------------------------
  // 필터 UI 동기화
  // ------------------------------------------------------------------------
  function syncFilterUI() {
    el.radiusGroup.querySelectorAll('.seg-btn').forEach((b) => {
      b.setAttribute('aria-checked', String(Number(b.dataset.radius) === state.radius));
    });
    el.situationGroup.querySelectorAll('.chip').forEach((b) => {
      const s = b.dataset.situation;
      const pressed = s === 'all' ? state.situations.size === 0 : state.situations.has(s);
      b.setAttribute('aria-pressed', String(pressed));
    });
    el.onlyParking.setAttribute('aria-pressed', String(state.onlyParking));
    el.onlyPhone.setAttribute('aria-pressed', String(state.onlyPhone));
    el.cuisineGroup.querySelectorAll('.chip').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.cuisine === state.cuisine));
    });
    el.excludeGroup.querySelectorAll('.chip').forEach((b) => {
      b.setAttribute('aria-pressed', String(state.excludes.has(b.dataset.exclude)));
    });
    el.districtGroup.querySelectorAll('.chip').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.district === state.demoDistrict));
    });
    updateLocationStatus();
  }

  function readOptions() {
    return {
      radius: state.radius,
      situations: new Set(state.situations),
      excludes: new Set(state.excludes),
      onlyParking: state.onlyParking,
      onlyPhone: state.onlyPhone,
      cuisine: state.cuisine
    };
  }

  function resetFilters(notify) {
    state.radius = DEFAULT_RADIUS;
    state.situations.clear();
    state.excludes.clear();
    state.onlyParking = false;
    state.onlyPhone = false;
    state.cuisine = '아무거나';
    syncFilterUI();
    if (notify) toast('조건을 처음 상태로 되돌렸어요');
  }

  // ------------------------------------------------------------------------
  // 위치
  // ------------------------------------------------------------------------
  function geoErrorFor(err) {
    const code = err && err.code;
    if (code === 1) return new Error('위치 권한이 꺼져 있어요. 브라우저 주소창 옆 설정에서 위치를 허용해 주세요.');
    if (code === 2) return new Error('현재 위치를 확인할 수 없어요. 잠시 후 다시 시도해 주세요.');
    if (code === 3) return new Error('위치 확인 시간이 초과됐어요. 다시 시도해 주세요.');
    return new Error('위치를 확인하지 못했어요.');
  }

  function requestGeolocation() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('이 브라우저에서는 위치 기능을 쓸 수 없어요.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        (err) => reject(geoErrorFor(err)),
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 120000 }
      );
    });
  }

  // ------------------------------------------------------------------------
  // 공통 분류 규칙
  // ------------------------------------------------------------------------
  function isCafeCategory(categoryName, groupCode) {
    return (
      groupCode === 'CE7' ||
      /카페|디저트|제과|베이커리|커피|티하우스|아이스크림|와플|도넛/.test(categoryName || '')
    );
  }

  function detectCuisine(categoryName, groupCode) {
    const c = categoryName || '';
    if (isCafeCategory(c, groupCode)) return '카페·디저트';
    if (/술집|주점|호프|이자카야|포차|와인|펍|pub/i.test(c)) return '술집';
    if (/분식|패스트푸드|패스트 푸드|김밥|떡볶이|토스트|핫도그|닭강정|도시락/.test(c)) return '분식·패스트푸드';
    if (/한식/.test(c)) return '한식';
    if (/일식|초밥|스시|라멘|돈카츠|우동|소바|오마카세/.test(c)) return '일식';
    if (/중식|중국|딤섬|마라/.test(c)) return '중식';
    if (/양식|이탈리안|프렌치|스테이크|레스토랑|브런치|오스테리아|비스트로|피자|버거|햄버거/.test(c)) {
      return '양식';
    }
    return '음식점';
  }

  function matchesCuisine(place, cuisine) {
    if (cuisine === '아무거나') return true;
    if (place.demo) return place.cuisine === cuisine;
    const c = place.categoryName || '';
    switch (cuisine) {
      case '카페·디저트':
        return place.isCafe;
      case '술집':
        return /술집|주점|호프|이자카야|포차|와인|펍|pub|맥주/i.test(c);
      case '한식':
        return /한식/.test(c);
      case '일식':
        return /일식|초밥|스시|라멘|돈카츠|우동|소바|오마카세/.test(c);
      case '중식':
        return /중식|중국|딤섬|마라/.test(c);
      case '양식':
        return /양식|이탈리안|프렌치|스테이크|레스토랑|브런치|오스테리아|비스트로|피자|버거|햄버거/.test(c);
      default:
        return true;
    }
  }

  function matchesSituation(place, situation, cuisine) {
    if (place.demo) {
      if (situation === '일반맛집' && cuisine === '카페·디저트' && place.cuisine === '카페·디저트') {
        return true;
      }
      return place.situations.indexOf(situation) !== -1;
    }
    if (situation === '일반맛집') return !place.isCafe || cuisine === '카페·디저트';
    if (situation === '데이트') {
      return place.hits.has('데이트') || DATE_CATEGORY_RE.test(place.categoryName);
    }
    if (situation === '회식') {
      return place.hits.has('회식') || GROUP_CATEGORY_RE.test(place.categoryName);
    }
    return false;
  }

  // ------------------------------------------------------------------------
  // 체험 모드
  // ------------------------------------------------------------------------
  function getDistrict(id) {
    for (let i = 0; i < DEMO_DISTRICTS.length; i++) {
      if (DEMO_DISTRICTS[i].id === id) return DEMO_DISTRICTS[i];
    }
    return null;
  }

  let demoPlacesCache = null;
  let demoParkingsCache = null;

  function getDemoPlaces() {
    if (demoPlacesCache) return demoPlacesCache;
    demoPlacesCache = DEMO_PLACES.map((p) => {
      const d = getDistrict(p.district);
      const ll = offsetCoord(d.lat, d.lng, p.dx, p.dy);
      return {
        id: p.id,
        name: p.name,
        cuisine: p.cuisine,
        isCafe: p.cuisine === '카페·디저트',
        situations: p.situations.slice(),
        phone: p.phone || '',
        address: d.name + ' 일대 · 체험용 샘플',
        categoryName: '체험용 샘플 · ' + p.cuisine,
        lat: ll.lat,
        lng: ll.lng,
        placeUrl: '',
        demo: true,
        district: p.district
      };
    });
    return demoPlacesCache;
  }

  function getDemoParkings() {
    if (demoParkingsCache) return demoParkingsCache;
    demoParkingsCache = DEMO_PARKINGS.map((pk) => {
      const d = getDistrict(pk.district);
      const ll = offsetCoord(d.lat, d.lng, pk.dx, pk.dy);
      return { id: pk.id, district: pk.district, name: pk.name, lat: ll.lat, lng: ll.lng };
    });
    return demoParkingsCache;
  }

  function nearestAmong(lat, lng, lots, maxD) {
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < lots.length; i++) {
      const d = haversine(lat, lng, lots[i].lat, lots[i].lng);
      if (d <= maxD && d < bestD) {
        bestD = d;
        best = lots[i];
      }
    }
    if (!best) return null;
    return {
      name: best.name,
      lat: best.lat,
      lng: best.lng,
      address: best.address || '',
      url: best.url || kakaoMapViewUrl(best.name, best.lat, best.lng),
      distance: bestD
    };
  }

  function nearestDistrict(geo) {
    let best = DEMO_DISTRICTS[0];
    let bestD = Infinity;
    DEMO_DISTRICTS.forEach((d) => {
      const dd = haversine(geo.lat, geo.lng, d.lat, d.lng);
      if (dd < bestD) {
        bestD = dd;
        best = d;
      }
    });
    return best;
  }

  function filterDemoList(center, opts, excludeId) {
    const sitList = opts.situations.size ? Array.from(opts.situations) : [];
    const all = getDemoPlaces();
    const inRadius = all.filter((p) => haversine(center.lat, center.lng, p.lat, p.lng) <= opts.radius);
    const closedIds = getClosedToday().ids; // 오늘 '닫혀 있어요'로 제외한 가게 ID
    const lots = getDemoParkings().map((pk) => ({
      name: pk.name,
      lat: pk.lat,
      lng: pk.lng,
      district: pk.district
    }));

    let list = inRadius.map((p) => Object.assign({}, p));

    list = list.filter((p) => {
      if (closedIds.indexOf(String(p.id)) !== -1) return false;
      if (!matchesCuisine(p, opts.cuisine)) return false;
      if (isPlaceExcluded(p, opts.excludes)) return false;
      if (opts.onlyPhone && !p.phone) return false;

      if (sitList.length) {
        const matched = sitList.filter((s) => matchesSituation(p, s, opts.cuisine));
        if (!matched.length) return false;
        p.matchedSituations = matched;
      } else {
        p.matchedSituations = p.isCafe ? ['데이트'] : ['일반맛집'];
      }

      if (opts.onlyParking) {
        const own = lots.filter((l) => l.district === p.district);
        const near = nearestAmong(p.lat, p.lng, own, PARKING_RADIUS);
        if (!near) return false;
      }
      return true;
    });

    if (excludeId && list.length > 1) {
      const rest = list.filter((p) => p.id !== excludeId);
      if (rest.length) list = rest;
    }

    return { inRadiusCount: inRadius.length, list: list };
  }

  function finishDemoPick(list, center, centerLabel, note) {
    const picked = list[Math.floor(Math.random() * list.length)];
    picked.matchedSituations = picked.matchedSituations || (picked.isCafe ? ['데이트'] : ['일반맛집']);

    const ownLots = getDemoParkings().filter((pk) => pk.district === picked.district);
    const near = nearestAmong(picked.lat, picked.lng, ownLots, PARKING_RADIUS);
    const parking = near
      ? {
          name: near.name,
          distance: near.distance,
          address: '체험용 샘플',
          url: near.url,
          demo: true
        }
      : null;

    return {
      ok: true,
      place: picked,
      parking: parking,
      centerLabel: centerLabel,
      note: note,
      distanceM: haversine(center.lat, center.lng, picked.lat, picked.lng),
      candidateCount: list.length
    };
  }

  async function findDemoPick(opts, excludeId) {
    let center = null;
    let centerLabel = '';
    let note = '';

    if (state.demoDistrict !== 'auto') {
      const d = getDistrict(state.demoDistrict);
      center = { lat: d.lat, lng: d.lng };
      centerLabel = d.name + ' 상권 기준 (체험용 샘플)';
    } else {
      if (!state.geo) {
        try {
          state.geo = await requestGeolocation();
          state.geoError = null;
        } catch (err) {
          state.geoError = (err && err.message) || '위치를 확인하지 못했어요.';
        }
      }

      if (state.geo) {
        const attempt = filterDemoList(state.geo, opts, excludeId);
        if (attempt.inRadiusCount > 0) {
          if (!attempt.list.length) return { ok: false, reason: 'no-candidates' };
          return finishDemoPick(attempt.list, state.geo, '현재 위치 기준 (체험용 샘플)', '');
        }
        const nearest = nearestDistrict(state.geo);
        center = { lat: nearest.lat, lng: nearest.lng };
        centerLabel = nearest.name + ' 상권 기준 (체험용 샘플)';
        note =
          '현재 위치 반경 ' +
          formatRadius(opts.radius) +
          " 안에는 체험용 샘플이 없어서, 가장 가까운 체험 상권 '" +
          nearest.name +
          "' 기준으로 뽑았어요.";
      } else {
        const d = getDistrict('seongsu');
        center = { lat: d.lat, lng: d.lng };
        centerLabel = d.name + ' 상권 기준 (체험용 샘플)';
        note =
          (state.geoError || '위치를 확인하지 못했어요.') +
          " 체험용 샘플 상권 '" +
          d.name +
          "' 기준으로 뽑았어요. 아래 '체험 상권'에서 다른 동네로 바꿔 볼 수 있어요.";
      }
    }

    const res = filterDemoList(center, opts, excludeId);
    if (!res.list.length) return { ok: false, reason: 'no-candidates' };
    return finishDemoPick(res.list, center, centerLabel, note);
  }

  // ------------------------------------------------------------------------
  // 실시간 모드 (카카오맵 Web JS SDK · services.Places)
  //   ※ 모든 검색은 매번 실시간 호출이며 결과를 저장하거나 캐싱하지 않습니다.
  // ------------------------------------------------------------------------
  let kakaoLoadPromise = null;

  function ensureKakaoLoaded() {
    if (window.kakao && window.kakao.maps && window.kakao.maps.services) {
      return Promise.resolve();
    }
    if (kakaoLoadPromise) return kakaoLoadPromise;

    kakaoLoadPromise = new Promise((resolve, reject) => {
      const key = String(CONFIG.KAKAO_JS_KEY || '').trim();
      let settled = false;
      const timer = setTimeout(() => fail('sdk-load-timeout'), 8000);

      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      };
      const fail = (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        kakaoLoadPromise = null;
        reject(new Error(code || 'sdk-load-failed'));
      };

      const start = () => {
        try {
          window.kakao.maps.load(done);
        } catch (e) {
          fail('sdk-load-failed');
        }
      };

      let script = document.getElementById('kakaoSdkScript');
      if (script) {
        script.addEventListener('load', start, { once: true });
        script.addEventListener('error', () => fail('sdk-load-failed'), { once: true });
        return;
      }
      script = document.createElement('script');
      script.id = 'kakaoSdkScript';
      script.async = true;
      script.src =
        'https://dapi.kakao.com/v2/maps/sdk.js?appkey=' +
        encodeURIComponent(key) +
        '&libraries=services&autoload=false';
      script.addEventListener('load', start, { once: true });
      script.addEventListener('error', () => fail('sdk-load-failed'), { once: true });
      document.head.appendChild(script);
    });

    return kakaoLoadPromise;
  }

  function kakaoSearchOnce(method, queryOrCode, center, radius, page) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error('kakao-search-timeout'));
      }, 10000);
      const kakao = window.kakao;
      const places = new kakao.maps.services.Places();
      const options = {
        location: new kakao.maps.LatLng(center.lat, center.lng),
        radius: radius,
        sort: kakao.maps.services.SortBy.DISTANCE,
        page: page || 1
      };
      const callback = (data, status) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (status === kakao.maps.services.Status.OK) resolve(data || []);
        else if (status === kakao.maps.services.Status.ZERO_RESULT) resolve([]);
        else reject(new Error('kakao-search-error'));
      };
      try {
        if (method === 'category') places.categorySearch(queryOrCode, callback, options);
        else places.keywordSearch(queryOrCode, callback, options);
      } catch (e) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(e);
        }
      }
    });
  }

  async function kakaoSearchPages(method, queryOrCode, center, radius, maxPages) {
    const out = [];
    for (let page = 1; page <= maxPages; page++) {
      const data = await kakaoSearchOnce(method, queryOrCode, center, radius, page);
      for (let i = 0; i < data.length; i++) out.push(data[i]);
      if (data.length < 15) break; // 마지막 페이지
    }
    return out;
  }

  function placeFromKakao(raw, center) {
    const lat = Number(raw.y);
    const lng = Number(raw.x);
    const categoryName = raw.category_name || '';
    const groupCode = raw.category_group_code || '';
    const isCafe = isCafeCategory(categoryName, groupCode);
    const rawDistance = raw.distance;
    const distanceM =
      rawDistance !== undefined && rawDistance !== null && rawDistance !== ''
        ? Number(rawDistance)
        : haversine(center.lat, center.lng, lat, lng);

    return {
      id: String(raw.id),
      name: raw.place_name || '',
      categoryName: categoryName,
      cuisine: detectCuisine(categoryName, groupCode),
      isCafe: isCafe,
      phone: raw.phone || '',
      address: raw.road_address_name || raw.address_name || '',
      lat: lat,
      lng: lng,
      placeUrl: raw.place_url || '',
      distanceM: distanceM,
      hits: new Set(), // 이번 뽑기에서 어떤 상황 키워드로 걸렸는지 (메모리 전용)
      matchedSituations: [],
      demo: false
    };
  }

  async function fetchLiveCandidates(center, opts, excludeId) {
    const radius = opts.radius;
    const sitList = opts.situations.size ? Array.from(opts.situations) : [];

    // 1) 기본 카테고리 실시간 검색 — 음식점(FD6) / 카페(CE7)
    const isCafeOnly = opts.cuisine === '카페·디저트';
    const baseCode = isCafeOnly ? 'CE7' : 'FD6';
    const basePages = isCafeOnly ? MAX_CE7_PAGES : MAX_FD6_PAGES;
    const baseTask = kakaoSearchPages('category', baseCode, center, radius, basePages);

    // 2) 상황별 키워드 보강 실시간 검색
    const kwTasks = [];
    sitList.forEach((sit) => {
      const kws = SITUATION_KEYWORDS[sit] || [];
      kws.forEach((kw) => {
        kwTasks.push({
          sit: sit,
          promise: kakaoSearchPages('keyword', kw, center, radius, 1).catch(() => [])
        });
      });
    });

    // 3) '주차 가까운 곳'이면 주변 주차장(PK6)도 실시간 조회 (사전 필터용)
    const parkingTask = opts.onlyParking
      ? kakaoSearchPages('category', 'PK6', center, Math.min(radius + PARKING_RADIUS, 5000), MAX_PARKING_PAGES).catch(
          () => []
        )
      : null;

    const baseResults = await baseTask;
    const kwResults = await Promise.all(kwTasks.map((t) => t.promise));
    const parkingRaw = parkingTask ? await parkingTask : null;

    const byId = new Map();
    const add = (raw, hit) => {
      const id = String(raw.id);
      let place = byId.get(id);
      if (!place) {
        place = placeFromKakao(raw, center);
        byId.set(id, place);
      }
      if (hit) place.hits.add(hit);
    };

    baseResults.forEach((raw) => add(raw, null));
    kwResults.forEach((list, i) => {
      const sit = kwTasks[i].sit;
      list.forEach((raw) => add(raw, sit));
    });

    let list = Array.from(byId.values());
    list = list.filter((p) => p.distanceM <= radius * 1.03);

    // 오늘 '닫혀 있어요'로 제외한 가게 ID는 모든 뽑기에서 제외
    const closedIds = getClosedToday().ids;
    if (closedIds.length) list = list.filter((p) => closedIds.indexOf(String(p.id)) === -1);

    // 상황 필터
    if (sitList.length) {
      list = list
        .map((p) => {
          p.matchedSituations = sitList.filter((s) => matchesSituation(p, s, opts.cuisine));
          return p;
        })
        .filter((p) => p.matchedSituations.length > 0);
    } else {
      list.forEach((p) => {
        p.matchedSituations = p.isCafe ? ['데이트'] : ['일반맛집'];
      });
    }

    // 음식 장르 필터
    if (opts.cuisine !== '아무거나') list = list.filter((p) => matchesCuisine(p, opts.cuisine));

    // '이건 빼고 뽑기' 제외 필터 (복수 선택)
    if (opts.excludes && opts.excludes.size) list = list.filter((p) => !isPlaceExcluded(p, opts.excludes));

    // 전화 예약 가능(번호 있음)
    if (opts.onlyPhone) list = list.filter((p) => !!p.phone);

    // 주차 가까운 곳 (반경 300m 내 PK6 존재)
    if (opts.onlyParking) {
      const lots = (parkingRaw || []).map((raw) => ({
        name: raw.place_name,
        lat: Number(raw.y),
        lng: Number(raw.x),
        address: raw.road_address_name || raw.address_name || '',
        url: raw.place_url || kakaoMapViewUrl(raw.place_name, Number(raw.y), Number(raw.x))
      }));
      list = list.filter((p) => {
        const near = nearestAmong(p.lat, p.lng, lots, PARKING_RADIUS);
        if (!near) return false;
        p.filterParking = near;
        return true;
      });
    }

    // '다른 곳 뽑기'면 직전에 뽑은 곳 제외 (후보가 1곳뿐이면 그대로)
    if (excludeId && list.length > 1) {
      const rest = list.filter((p) => p.id !== excludeId);
      if (rest.length) list = rest;
    }

    return { list: list };
  }

  async function fetchNearestParkingLive(lat, lng) {
    const data = await kakaoSearchOnce('category', 'PK6', { lat: lat, lng: lng }, PARKING_RADIUS, 1);
    if (!data.length) return null;
    const raw = data[0];
    const plat = Number(raw.y);
    const plng = Number(raw.x);
    const d =
      raw.distance !== undefined && raw.distance !== null && raw.distance !== ''
        ? Number(raw.distance)
        : haversine(lat, lng, plat, plng);
    if (d > PARKING_RADIUS) return null;
    return {
      name: raw.place_name,
      lat: plat,
      lng: plng,
      distance: d,
      address: raw.road_address_name || raw.address_name || '',
      url: raw.place_url || kakaoMapViewUrl(raw.place_name, plat, plng),
      demo: false
    };
  }

  async function findLivePick(opts, excludeId) {
    try {
      await ensureKakaoLoaded();
    } catch (e) {
      return { ok: false, reason: 'sdk-error' };
    }

    if (!state.geo) {
      try {
        state.geo = await requestGeolocation();
        state.geoError = null;
      } catch (err) {
        state.geoError = (err && err.message) || '위치를 확인하지 못했어요.';
        return { ok: false, reason: 'no-geo', message: state.geoError };
      }
    }

    const center = state.geo;
    let res;
    try {
      res = await fetchLiveCandidates(center, opts, excludeId);
    } catch (e) {
      return {
        ok: false,
        reason: 'search-error',
        message: '장소를 검색하는 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.'
      };
    }

    if (!res.list.length) return { ok: false, reason: 'no-candidates' };

    const picked = res.list[Math.floor(Math.random() * res.list.length)];

    let parking = null;
    try {
      parking = await fetchNearestParkingLive(picked.lat, picked.lng);
    } catch (e) {
      parking = null;
    }
    if (!parking && picked.filterParking) {
      const fp = picked.filterParking;
      parking = {
        name: fp.name,
        distance: fp.distance,
        address: fp.address || '',
        url: fp.url,
        demo: false
      };
    }

    return {
      ok: true,
      place: picked,
      parking: parking,
      centerLabel: '현재 위치 기준',
      note: '',
      distanceM: haversine(center.lat, center.lng, picked.lat, picked.lng),
      candidateCount: res.list.length
    };
  }

  // ------------------------------------------------------------------------
  // 4번째 뽑기 안내 모달 (부드러운 구독·좋아요 유도)
  // ------------------------------------------------------------------------
  function needsSubscribePrompt() {
    const free = Math.max(0, Number(CONFIG.FREE_ROLLS_BEFORE_PROMPT) || 0);
    if (free === 0) return false;
    if (getRollState().count < free) return false;
    try {
      if (sessionStorage.getItem(SS_KEYS.grace) === todayKey()) return false;
    } catch (e) {
      /* 무시 */
    }
    return true;
  }

  function grantGrace() {
    try {
      sessionStorage.setItem(SS_KEYS.grace, todayKey());
    } catch (e) {
      /* 무시 */
    }
  }

  function openSubscribeDialog(excludeLast) {
    const free = Math.max(0, Number(CONFIG.FREE_ROLLS_BEFORE_PROMPT) || 0);
    el.modalTitle.textContent = '오늘 ' + free + '곳을 뽑아 보셨네요!';
    el.modalDesc.textContent =
      '채널 구독·팔로우 하시면 계속 신상 맛집 기능 만들어 갈게요. 모은 포인트로 지금 바로 한 번 더 뽑을 수도 있어요.';
    el.modalNote.hidden = true;
    el.modalNote.textContent = '';
    state.pendingExcludeLast = !!excludeLast;
    renderPoints();
    if (typeof el.dialog.showModal === 'function') el.dialog.showModal();
    else el.dialog.setAttribute('open', '');
  }

  function closeSubscribeDialog() {
    if (typeof el.dialog.close === 'function') el.dialog.close();
    else el.dialog.removeAttribute('open');
  }

  // ------------------------------------------------------------------------
  // 결과 / 오류 화면
  // ------------------------------------------------------------------------
  function showState(name) {
    el.emptyState.hidden = name !== 'empty';
    el.loadingState.hidden = name !== 'loading';
    el.errorState.hidden = name !== 'error';
    el.resultCard.hidden = name !== 'result';
  }

  function setBusy(busy, loadingMessage) {
    state.rolling = busy;
    el.rollBtn.disabled = busy;
    el.rollBtn.classList.toggle('is-loading', busy);
    el.rollBtnLabel.textContent = busy ? '찾는 중…' : '한 곳 뽑아줘!';
    el.rollBtnIcon.innerHTML = busy
      ? '<span class="spinner spinner-light" aria-hidden="true"></span>'
      : ICON.dice;
    if (busy) {
      el.loadingText.textContent = loadingMessage || '주변에서 조건에 맞는 곳을 찾고 있어요…';
      showState('loading');
    }
  }

  function addErrorButton(label, action, primary) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'small-btn' + (primary ? ' is-primary' : '');
    b.dataset.errorAction = action;
    b.textContent = label;
    el.errorAction.appendChild(b);
  }

  function renderFailure(f) {
    el.errorAction.innerHTML = '';

    if (f.reason === 'no-geo') {
      el.errorTitle.textContent = '위치를 확인할 수 없어요';
      el.errorDesc.textContent =
        (f.message || '위치 권한이 필요해요.') +
        ' 브라우저 주소창 옆 사이트 설정에서 위치를 "허용"으로 바꾼 뒤 다시 눌러 주세요.';
      addErrorButton('다시 시도', 'retry', true);
    } else if (f.reason === 'no-candidates') {
      el.errorTitle.textContent = '조건에 맞는 곳이 없어요';
      const closedN = getClosedToday().ids.length;
      let msg =
        '반경 ' +
        formatRadius(state.radius) +
        ' 안에서 ' +
        (closedN ? '오늘 닫힌 곳 ' + closedN + '곳을 빼고 ' : '') +
        '조건에 맞는 곳을 찾지 못했어요. ';
      if (state.onlyParking) msg += "'주차 가까운 곳' 조건을 끄거나 ";
      if (state.excludes.size) msg += "'이건 빼고' 제외 조건을 끄거나 ";
      if (closedN) msg += "'오늘 닫힌 곳'을 복구하거나 ";
      msg += '반경을 넓히거나 상황·장르를 바꿔서 다시 뽑아 보세요.';
      if (isDemoActive()) msg += ' (체험용 샘플 기준)';
      el.errorDesc.textContent = msg;
      if (state.radius < RADIUS_OPTIONS[RADIUS_OPTIONS.length - 1]) {
        addErrorButton('반경 ' + formatRadius(nextRadius(state.radius)) + '로 넓혀 다시 뽑기', 'widen', true);
      }
      addErrorButton('조건 초기화하고 다시 뽑기', 'reset-and-roll', false);
      if (closedN) addErrorButton('오늘 닫힌 곳 복구하고 다시 뽑기', 'restore-closed', false);
    } else if (f.reason === 'sdk-error') {
      el.errorTitle.textContent = '카카오 지도 SDK를 불러오지 못했어요';
      el.errorDesc.textContent =
        'config.js의 KAKAO_JS_KEY가 맞는지, developers.kakao.com → 플랫폼 → Web에 이 사이트 도메인이 등록됐는지 확인해 주세요. 지금은 체험 모드로 먼저 둘러볼 수 있어요.';
      addErrorButton('체험 모드로 먼저 둘러보기', 'use-demo', true);
      addErrorButton('다시 시도', 'retry', false);
    } else {
      el.errorTitle.textContent = '잠시 문제가 생겼어요';
      el.errorDesc.textContent =
        f.message || '다시 한 번 눌러 주세요. 계속 안 되면 카카오 키·도메인 설정을 확인해 주세요.';
      addErrorButton('다시 시도', 'retry', true);
      if (hasKakaoKey() && !state.forceDemo) {
        addErrorButton('체험 모드로 먼저 둘러보기', 'use-demo', false);
      }
    }
  }

  // ------------------------------------------------------------------------
  // 결과 카드 렌더링
  // ------------------------------------------------------------------------
  function resetReviewDraft(placeId) {
    reviewDraft.placeId = placeId;
    reviewDraft.stars = 0;
    reviewDraft.tags = new Set();
    // 예약·확인 버튼을 눌렀던 가게는 '예약 방문'을 자동으로 체크해 둡니다.
    reviewDraft.reserved = placeId ? hasContacted(placeId) : false;
  }

  function syncReservedUi() {
    if (!el.resultCard) return;
    const toggle = el.resultCard.querySelector('#reservedToggle');
    const hint = el.resultCard.querySelector('#reservedHint');
    if (toggle) toggle.setAttribute('aria-pressed', String(!!reviewDraft.reserved));
    if (hint) {
      hint.textContent = reviewDraft.reserved
        ? '예약 버튼 이용 후기로 표시돼요 · 자동 검증 전'
        : '예약·확인 버튼을 누른 가게면 자동으로 체크돼요';
    }
  }

  function handleContactClick(kind, place) {
    const award = awardPoints('contact', place.id);
    if (reviewDraft.placeId === place.id) {
      reviewDraft.reserved = true;
      syncReservedUi();
    }
    const sampleNote = kind === 'demo-phone' ? '체험용 샘플 번호라 실제 전화는 안 걸려요 · ' : '';
    if (award.added) {
      toast(sampleNote + '예약·확인 눌렀어요 +' + award.added + 'P (보유 ' + award.balance + 'P)');
    } else {
      toast(sampleNote + '오늘 이 가게 예약·확인 포인트는 이미 받았어요');
    }
  }

  function renderReviewsFor(placeId) {
    const list = getPlaceReviews(placeId);
    const ul = el.resultCard.querySelector('#reviewList');
    const empty = el.resultCard.querySelector('#reviewEmpty');
    const countEl = el.resultCard.querySelector('#reviewCount');
    if (!ul) return;

    if (!list.length) {
      ul.innerHTML = '';
      if (empty) empty.hidden = false;
      if (countEl) countEl.textContent = '';
      return;
    }

    if (empty) empty.hidden = true;
    const sum = list.reduce((acc, r) => acc + (Number(r.stars) || 0), 0);
    const avg = sum / list.length;
    if (countEl) countEl.textContent = '내 기록 ' + list.length + '개 · 평균 ' + avg.toFixed(1) + '점';

    ul.innerHTML = list
      .slice()
      .reverse()
      .map((r) => {
        const stars = [1, 2, 3, 4, 5]
          .map((i) => '<span class="rs' + (i <= Number(r.stars) ? ' on' : '') + '">' + ICON.starSm + '</span>')
          .join('');
        const tags =
          Array.isArray(r.tags) && r.tags.length
            ? '<div class="review-tags">' + r.tags.map((t) => '<span class="review-tag">' + esc(t) + '</span>').join('') + '</div>'
            : '';
        const memo = r.memo ? '<p class="review-memo">' + esc(r.memo) + '</p>' : '';
        const reservedBadge = r.reserved
          ? '<span class="review-reserved-badge" title="예약 버튼 이용 후기 · 자동 검증 전">[예약 후기]</span>'
          : '';
        return (
          '<li class="review-item">' +
          '<div class="review-item-head">' +
          '<span class="review-stars" aria-label="별점 ' + (Number(r.stars) || 0) + '점">' + stars + '</span>' +
          reservedBadge +
          '<span class="review-date">' + esc(formatDate(r.createdAt)) + '</span>' +
          '<button type="button" class="review-del" data-del="' + esc(r.id) + '">삭제</button>' +
          '</div>' +
          tags +
          memo +
          '</li>'
        );
      })
      .join('');
  }

  function reviewSectionHtml() {
    const starButtons = [1, 2, 3, 4, 5]
      .map(
        (n) =>
          '<button type="button" class="star-btn" data-star="' + n + '" aria-label="' + n + '점" aria-pressed="false">' +
          ICON.star +
          '</button>'
      )
      .join('');
    const tagButtons = REVIEW_TAGS.map(
      (t) => '<button type="button" class="chip chip-sm" data-tag="' + esc(t) + '" aria-pressed="false">' + esc(t) + '</button>'
    ).join('');

    return (
      '<section class="review-sec" aria-label="내 평점과 한줄 메모">' +
      '<div class="review-head">' +
      '<h3>내 평점 · 한줄 메모</h3>' +
      '<span class="review-count" id="reviewCount"></span>' +
      '</div>' +
      '<div class="review-form">' +
      '<div class="star-input" role="group" aria-label="별점 선택">' + starButtons +
      '<span class="star-value" id="starValue">별점을 골라 주세요</span></div>' +
      '<div class="tag-row" role="group" aria-label="상황 태그">' + tagButtons + '</div>' +
      '<div class="reserved-row">' +
      '<button type="button" class="chip chip-sm chip-reserved" id="reservedToggle" aria-pressed="' +
      (reviewDraft.reserved ? 'true' : 'false') +
      '" title="예약 버튼 이용 후기로 표시 (자동 검증 전)">예약 방문</button>' +
      '<span class="reserved-hint" id="reservedHint">' +
      (reviewDraft.reserved
        ? '예약 버튼 이용 후기로 표시돼요 · 자동 검증 전'
        : '예약·확인 버튼을 누른 가게면 자동으로 체크돼요') +
      '</span>' +
      '</div>' +
      '<div class="memo-row">' +
      '<input class="memo-input" id="memoInput" type="text" maxlength="80" placeholder="한줄 메모 (예: 점심엔 웨이팅 없어요)" autocomplete="off" aria-label="한줄 메모">' +
      '<button type="button" class="btn-save" id="reviewSave">기록 저장</button>' +
      '</div>' +
      '</div>' +
      '<ul class="review-list" id="reviewList"></ul>' +
      '<p class="review-empty" id="reviewEmpty">아직 남긴 기록이 없어요. 직접 다녀와서 남기는 첫 기록을 기다릴게요.</p>' +
      '<p class="review-reserved-note">[예약 후기]는 예약 버튼 이용 후기 · 자동 검증 전이에요. 실제 예약·방문·영수증 인증이 아니며, 영수증 인증은 추후 연결할 수 있어요.</p>' +
      '<p class="review-note">지금은 이 기기에만 저장돼요 · 추후 공유 DB로 연결될 예정</p>' +
      '</section>'
    );
  }

  function renderResult(result) {
    state.lastResult = result;
    const p = result.place;
    const demo = !!p.demo;
    resetReviewDraft(p.id);

    const situations =
      p.matchedSituations && p.matchedSituations.length
        ? p.matchedSituations
        : p.demo
          ? p.situations
          : p.isCafe
            ? ['데이트']
            : ['일반맛집'];

    const badges = [];
    badges.push('<span class="badge badge-cuisine">' + esc(p.cuisine || '음식점') + '</span>');
    situations.forEach((s) => badges.push('<span class="badge badge-soft">' + esc(s) + '</span>'));
    if (demo) badges.push('<span class="badge badge-sample">체험용 샘플</span>');

    const mapUrl = demo ? kakaoMapViewUrl(p.name, p.lat.toFixed(6), p.lng.toFixed(6)) : p.placeUrl || kakaoMapViewUrl(p.name, p.lat.toFixed(6), p.lng.toFixed(6));
    const routeUrl = kakaoRouteUrl(p.name, p.lat.toFixed(6), p.lng.toFixed(6));
    const phone = p.phone || '';
    const telHref = 'tel:' + phone.replace(/[^0-9+]/g, '');

    let parkingInner;
    if (result.parking) {
      const pk = result.parking;
      parkingInner =
        '<p class="parking-name">' + esc(pk.name) + '</p>' +
        '<p class="parking-meta">약 ' + esc(formatDistance(pk.distance)) + ' · 도보 ' + walkMinutes(pk.distance) + '분' +
        (pk.address ? ' · ' + esc(pk.address) : '') + '</p>' +
        '<a class="parking-link" href="' + esc(pk.url) + '" target="_blank" rel="noopener">카카오맵에서 보기 ' + ICON.arrow + '</a>';
    } else {
      parkingInner =
        '<p class="parking-empty">반경 300m 안에 등록된 주차장이 없어요.' +
        (demo ? ' (체험용 샘플 기준)' : '') +
        ' 방문 전 카카오맵에서 주변 주차장을 확인해 보세요.</p>';
    }

    const phoneAction = phone
      ? '<a class="act" id="phoneBtn" data-contact="phone" href="' + esc(telHref) + '"' + (demo ? ' data-demo-phone="1"' : '') + '>' + ICON.phone + '<span>전화 예약</span></a>'
      : '<button class="act is-disabled" type="button" data-no-phone="1" aria-disabled="true">' + ICON.phone + '<span>전화 예약</span></button>';

    el.resultCard.innerHTML =
      '<div class="badge-row">' + badges.join('') + '</div>' +
      '<h2 class="place-name">' + esc(p.name) + '</h2>' +
      '<p class="place-category">' + (demo ? '체험용 샘플 · 실제 가게 정보 아님' : esc(p.categoryName)) + '</p>' +
      (demo
        ? '<p class="sample-note"><strong>체험용 샘플</strong>이에요. 실제 가게·영업·주차 정보가 아니고, 카카오맵 버튼은 샘플 좌표로 지도만 열려요.</p>'
        : '') +
      '<dl class="place-meta">' +
      '<div class="meta-row"><dt>거리</dt><dd>약 ' + esc(formatDistance(result.distanceM)) +
      ' <span class="meta-sub">· ' + esc(result.centerLabel) + '</span></dd></div>' +
      '<div class="meta-row"><dt>주소</dt><dd>' + esc(p.address || '주소 정보 없음') + '</dd></div>' +
      '<div class="meta-row"><dt>전화</dt><dd>' +
      (phone ? esc(phone) + (demo ? ' <span class="meta-sub">(샘플 번호)</span>' : '') : '<span class="meta-sub">전화번호 정보 없음</span>') +
      '</dd></div>' +
      '</dl>' +
      (result.note ? '<p class="result-note">' + esc(result.note) + '</p>' : '') +
      '<div class="parking-box">' +
      '<div class="parking-head">' +
      '<span class="p-badge" aria-hidden="true">P</span>' +
      '<h3 class="parking-title">가까운 주차장</h3>' +
      '<span class="parking-sub">' + (demo ? '샘플 · ' : '') + '반경 300m</span>' +
      '</div>' +
      parkingInner +
      '</div>' +
      '<div class="action-row">' +
      '<a class="act act-primary act-wide" id="mapBtn" data-contact="map" href="' + esc(mapUrl) + '" target="_blank" rel="noopener">' + ICON.map + '<span>영업시간·리뷰 보기 (카카오맵)</span></a>' +
      '<p class="hours-note">카카오 API는 영업시간을 주지 않아 방문 전 확인해 주세요</p>' +
      phoneAction +
      '<a class="act" href="' + esc(routeUrl) + '" target="_blank" rel="noopener">' + ICON.route + '<span>길찾기</span></a>' +
      '<button class="act act-wide act-share" type="button" id="shareBtn">' + ICON.share + '<span>1초 공유</span></button>' +
      '<button class="act act-wide act-reroll" type="button" id="rerollBtn">' + ICON.dice + '<span>다른 곳 뽑기</span></button>' +
      '<button class="act act-wide act-closed" type="button" id="closedBtn">' + ICON.clock + '<span>지금 닫혀 있어요 · 오늘 제외</span></button>' +
      '</div>' +
      reviewSectionHtml();

    bindResultCardEvents(p);
    renderReviewsFor(p.id);

    el.resultCard.classList.remove('is-new');
    // 애니메이션 재시작
    void el.resultCard.offsetWidth;
    el.resultCard.classList.add('is-new');
  }

  function bindResultCardEvents(place) {
    const reroll = el.resultCard.querySelector('#rerollBtn');
    if (reroll) reroll.addEventListener('click', () => handleRollClick(true));

    const closedBtn = el.resultCard.querySelector('#closedBtn');
    if (closedBtn) closedBtn.addEventListener('click', () => handleClosedClick(place));

    const shareBtn = el.resultCard.querySelector('#shareBtn');
    if (shareBtn) shareBtn.addEventListener('click', () => handleShare(place));

    const mapBtn = el.resultCard.querySelector('#mapBtn');
    if (mapBtn) mapBtn.addEventListener('click', () => handleContactClick('map', place));

    const phoneBtn = el.resultCard.querySelector('#phoneBtn');
    if (phoneBtn) {
      phoneBtn.addEventListener('click', (ev) => {
        if (phoneBtn.hasAttribute('data-demo-phone')) {
          ev.preventDefault();
          handleContactClick('demo-phone', place);
        } else {
          handleContactClick('phone', place);
        }
      });
    }

    el.resultCard.querySelectorAll('.act[data-no-phone]').forEach((node) => {
      node.addEventListener('click', (ev) => {
        ev.preventDefault();
        toast('이 가게는 전화번호 정보가 없어요');
      });
    });

    const reservedToggle = el.resultCard.querySelector('#reservedToggle');
    if (reservedToggle) {
      reservedToggle.addEventListener('click', () => {
        reviewDraft.reserved = !reviewDraft.reserved;
        syncReservedUi();
      });
    }

    const starBtns = Array.from(el.resultCard.querySelectorAll('.star-btn'));
    const starValue = el.resultCard.querySelector('#starValue');
    starBtns.forEach((btn, idx) => {
      btn.addEventListener('click', () => {
        const n = Number(btn.dataset.star);
        reviewDraft.stars = n;
        starBtns.forEach((b, i) => {
          const on = i < n;
          b.classList.toggle('is-on', on);
          b.setAttribute('aria-pressed', String(on));
        });
        starValue.textContent = n + '점 · ' + STAR_WORDS[n];
        starValue.classList.add('is-set');
        void idx;
      });
    });

    const tagBtns = Array.from(el.resultCard.querySelectorAll('.tag-row .chip'));
    tagBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const tag = btn.dataset.tag;
        if (reviewDraft.tags.has(tag)) {
          reviewDraft.tags.delete(tag);
          btn.setAttribute('aria-pressed', 'false');
        } else {
          reviewDraft.tags.add(tag);
          btn.setAttribute('aria-pressed', 'true');
        }
      });
    });

    const memoInput = el.resultCard.querySelector('#memoInput');
    const saveBtn = el.resultCard.querySelector('#reviewSave');
    saveBtn.addEventListener('click', () => {
      if (reviewDraft.stars < 1) {
        toast('별점을 먼저 골라 주세요');
        if (starBtns[0]) starBtns[0].focus();
        return;
      }
      const review = {
        id: 'r_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        stars: reviewDraft.stars,
        tags: Array.from(reviewDraft.tags),
        memo: memoInput.value.trim(),
        reserved: !!reviewDraft.reserved,
        createdAt: new Date().toISOString()
      };
      if (!addPlaceReview(place.id, review)) return;
      const award = awardPoints('review', place.id);

      // 폼 초기화
      reviewDraft.stars = 0;
      reviewDraft.tags = new Set();
      reviewDraft.reserved = hasContacted(place.id);
      memoInput.value = '';
      starBtns.forEach((b) => {
        b.classList.remove('is-on');
        b.setAttribute('aria-pressed', 'false');
      });
      starValue.textContent = '별점을 골라 주세요';
      starValue.classList.remove('is-set');
      tagBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
      syncReservedUi();

      renderReviewsFor(place.id);
      toast(
        award.added
          ? '기록을 저장했어요 · 기록 +' + award.added + 'P (보유 ' + award.balance + 'P)'
          : '기록을 저장했어요'
      );
    });

    memoInput.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        saveBtn.click();
      }
    });

    const reviewList = el.resultCard.querySelector('#reviewList');
    reviewList.addEventListener('click', (ev) => {
      const del = ev.target.closest('[data-del]');
      if (!del) return;
      if (removePlaceReview(place.id, del.getAttribute('data-del'))) {
        renderReviewsFor(place.id);
        toast('기록을 삭제했어요');
      }
    });
  }

  // ------------------------------------------------------------------------
  // 뽑기 실행
  // ------------------------------------------------------------------------
  function handleRollClick(excludeLast) {
    if (state.rolling) return;
    if (needsSubscribePrompt()) {
      openSubscribeDialog(!!excludeLast);
      return;
    }
    performRoll(!!excludeLast, false);
  }

  // '지금 닫혀 있어요 · 오늘 제외' — 가게 ID+오늘 날짜만 저장하고,
  // 뽑기 횟수 차감 없이 바로 다른 곳 1곳으로 교체합니다.
  function handleClosedClick(place) {
    if (state.rolling || !place) return;
    addClosedToday(place.id);
    renderClosedToday();
    toast('오늘 목록에서 뺐어요 · 내일 자동 복구');
    performRoll(false, false, true);
  }

  // 20P를 내고 1회 더 뽑기 (무료 횟수·모달을 거치지 않고 바로 진행, 성공했을 때만 차감)
  function handlePaidRoll(excludeLast) {
    if (state.rolling) return;
    if (getPointsState().balance < POINT_ROLL_COST) {
      toast('포인트가 부족해요. 20P가 모이면 1회 더 뽑을 수 있어요');
      renderPoints();
      return;
    }
    performRoll(!!excludeLast, true);
  }

  // swap=true: '닫혀 있어요'로 인한 자동 교체 — 뽑기 횟수 차감·포인트 차감·구독 모달 없이 진행
  async function performRoll(excludeLast, paid, swap) {
    if (state.rolling) return;
    const isSwap = !!swap;

    const demo = isDemoActive();
    const needGeoFirst = !state.geo && (state.demoDistrict === 'auto' || !demo);
    const loadingMessage = isSwap
      ? '오늘 닫힌 곳을 빼고 다른 곳을 찾고 있어요…'
      : needGeoFirst
        ? '현재 위치를 확인하고 있어요…'
        : '주변에서 조건에 맞는 곳을 찾고 있어요…';
    setBusy(true, loadingMessage);

    try {
      const opts = readOptions();
      const excludeId = excludeLast ? state.lastPickId : null;
      const result = demo ? await findDemoPick(opts, excludeId) : await findLivePick(opts, excludeId);

      if (result.ok) {
        if (paid) {
          const spent = spendPoints(POINT_ROLL_COST);
          if (!spent) {
            toast('포인트가 부족해 1회 더 뽑기를 진행하지 못했어요');
            showState(state.lastResult ? 'result' : 'empty');
            return;
          }
        }
        if (!isSwap) incrementRollsToday();
        state.lastPickId = result.place.id;
        renderResult(result);
        showState('result');
        addRecentPick(result);
        renderRecent();
        renderRollCount();
        renderClosedToday();
        updateLocationStatus();
        if (paid) toast('20P로 1회 더 뽑았어요 · 남은 ' + getPointsState().balance + 'P');
        try {
          el.resultArea.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } catch (e) {
          /* 무시 */
        }
      } else {
        renderFailure(result);
        showState('error');
        renderClosedToday();
        updateLocationStatus();
      }
    } catch (err) {
      renderFailure({
        ok: false,
        reason: 'search-error',
        message: '잠시 문제가 생겼어요. 다시 한 번 눌러 주세요.'
      });
      showState('error');
    } finally {
      setBusy(false);
    }
  }

  // ------------------------------------------------------------------------
  // 이벤트 연결
  // ------------------------------------------------------------------------
  function bindStaticEvents() {
    // 반경
    el.radiusGroup.addEventListener('click', (ev) => {
      const btn = ev.target.closest('.seg-btn');
      if (!btn) return;
      state.radius = Number(btn.dataset.radius);
      syncFilterUI();
    });

    // 상황 (복수 선택 + 전체)
    el.situationGroup.addEventListener('click', (ev) => {
      const btn = ev.target.closest('.chip');
      if (!btn) return;
      const value = btn.dataset.situation;
      if (value === 'all') {
        state.situations.clear();
      } else if (state.situations.has(value)) {
        state.situations.delete(value);
      } else {
        state.situations.add(value);
      }
      syncFilterUI();
    });

    // 추가 옵션 토글
    el.onlyParking.addEventListener('click', () => {
      state.onlyParking = !state.onlyParking;
      syncFilterUI();
    });
    el.onlyPhone.addEventListener('click', () => {
      state.onlyPhone = !state.onlyPhone;
      syncFilterUI();
    });

    // 음식 장르
    el.cuisineGroup.addEventListener('click', (ev) => {
      const btn = ev.target.closest('.chip');
      if (!btn) return;
      state.cuisine = btn.dataset.cuisine;
      syncFilterUI();
    });

    // 이건 빼고 뽑기 (복수 선택)
    el.excludeGroup.addEventListener('click', (ev) => {
      const btn = ev.target.closest('.chip');
      if (!btn) return;
      const value = btn.dataset.exclude;
      if (state.excludes.has(value)) state.excludes.delete(value);
      else state.excludes.add(value);
      syncFilterUI();
    });

    // 조건 초기화
    el.resetFilters.addEventListener('click', () => resetFilters(true));

    // 오늘 닫힌 곳 제외 복구
    if (el.closedTodayReset) {
      el.closedTodayReset.addEventListener('click', () => resetClosedToday(true));
    }

    // 체험 상권
    el.districtGroup.addEventListener('click', (ev) => {
      const btn = ev.target.closest('.chip');
      if (!btn) return;
      state.demoDistrict = btn.dataset.district;
      syncFilterUI();
    });

    // 뽑기
    el.rollBtn.addEventListener('click', () => handleRollClick(false));

    // 20P로 1회 더 뽑기 (상단 버튼)
    el.pointsRollBtn.addEventListener('click', () => handlePaidRoll(false));

    // 방금 뽑은 곳 다시 보기 (sessionStorage)
    el.recentList.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-recent]');
      if (!btn) return;
      reopenRecent(btn.getAttribute('data-recent'));
    });

    // 체험 데이터 초기화
    el.resetDemoBtn.addEventListener('click', () => {
      if (!window.confirm('체험 데이터(리뷰·오늘 뽑기 횟수·포인트·방금 뽑은 곳·오늘 닫힌 곳 제외)를 모두 지울까요?')) return;
      try {
        localStorage.removeItem(LS_KEYS.reviews);
        localStorage.removeItem(LS_KEYS.rolls);
        localStorage.removeItem(LS_KEYS.points);
        localStorage.removeItem(LS_KEYS.closedToday);
        sessionStorage.removeItem(SS_KEYS.grace);
        sessionStorage.removeItem(SS_KEYS.recent);
      } catch (e) {
        /* 무시 */
      }
      state.lastPickId = null;
      state.lastResult = null;
      resetReviewDraft(null);
      renderRollCount();
      renderPoints();
      renderRecent();
      renderClosedToday();
      showState('empty');
      toast('체험 데이터를 모두 지웠어요');
    });

    // 오류 화면 버튼
    el.errorAction.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-error-action]');
      if (!btn) return;
      const action = btn.dataset.errorAction;
      if (action === 'retry') {
        performRoll(false);
      } else if (action === 'widen') {
        state.radius = nextRadius(state.radius);
        syncFilterUI();
        performRoll(false);
      } else if (action === 'reset-and-roll') {
        resetFilters(false);
        performRoll(false);
      } else if (action === 'restore-closed') {
        resetClosedToday(false);
        performRoll(false);
      } else if (action === 'use-demo') {
        state.forceDemo = true;
        syncModeUI();
        showState('empty');
        toast('체험 모드로 바꿨어요. 다시 뽑아 보세요!');
      }
    });

    // 모달
    el.modalPrimary.addEventListener('click', () => {
      const url = String(CONFIG.SUBSCRIBE_URL || '').trim();
      if (!url) {
        el.modalNote.hidden = false;
        el.modalNote.textContent =
          '아직 구독 링크가 설정되지 않았어요. config.js의 SUBSCRIBE_URL에 스레드·유튜브 주소를 넣으면 여기로 연결돼요.';
        return;
      }
      grantGrace();
      closeSubscribeDialog();
      window.open(url, '_blank', 'noopener');
      performRoll(state.pendingExcludeLast);
    });

    el.modalSecondary.addEventListener('click', () => {
      grantGrace();
      closeSubscribeDialog();
      performRoll(state.pendingExcludeLast, false);
    });

    // 모달: 20P로 1회 더 뽑기
    el.modalPoints.addEventListener('click', () => {
      if (state.rolling) return;
      if (getPointsState().balance < POINT_ROLL_COST) {
        toast('포인트가 부족해요. 20P가 모이면 1회 더 뽑을 수 있어요');
        renderPoints();
        return;
      }
      const excludeLast = state.pendingExcludeLast;
      closeSubscribeDialog();
      performRoll(excludeLast, true);
    });

    el.modalClose.addEventListener('click', closeSubscribeDialog);

    // 바깥(백드롭) 클릭 시 닫기
    el.dialog.addEventListener('click', (ev) => {
      if (ev.target === el.dialog) closeSubscribeDialog();
    });
  }

  // ------------------------------------------------------------------------
  // 시작
  // ------------------------------------------------------------------------
  function init() {
    el = {
      themeToggle: $('themeToggle'),
      demoBadge: $('demoBadge'),
      demoNotice: $('demoNotice'),
      resetDemoBtn: $('resetDemoBtn'),
      radiusGroup: $('radiusGroup'),
      situationGroup: $('situationGroup'),
      onlyParking: $('onlyParking'),
      onlyPhone: $('onlyPhone'),
      cuisineGroup: $('cuisineGroup'),
      excludeGroup: $('excludeGroup'),
      resetFilters: $('resetFilters'),
      closedTodayRow: $('closedTodayRow'),
      closedTodayReset: $('closedTodayReset'),
      rollBtn: $('rollBtn'),
      rollBtnIcon: $('rollBtnIcon'),
      rollBtnLabel: $('rollBtnLabel'),
      locationStatus: $('locationStatus'),
      rollCount: $('rollCount'),
      pointsValue: $('pointsValue'),
      pointsRollBtn: $('pointsRollBtn'),
      demoDistrictRow: $('demoDistrictRow'),
      districtGroup: $('districtGroup'),
      resultArea: $('resultArea'),
      emptyState: $('emptyState'),
      loadingState: $('loadingState'),
      loadingText: $('loadingText'),
      errorState: $('errorState'),
      errorTitle: $('errorTitle'),
      errorDesc: $('errorDesc'),
      errorAction: $('errorAction'),
      resultCard: $('resultCard'),
      recentBox: $('recentBox'),
      recentList: $('recentList'),
      recentCount: $('recentCount'),
      dialog: $('subscribeDialog'),
      modalTitle: $('modalTitle'),
      modalDesc: $('modalDesc'),
      modalNote: $('modalNote'),
      modalPrimary: $('modalPrimary'),
      modalPoints: $('modalPoints'),
      modalPointsNote: $('modalPointsNote'),
      modalSecondary: $('modalSecondary'),
      modalClose: $('modalClose'),
      toast: $('toast')
    };

    initTheme();
    bindStaticEvents();
    syncFilterUI();
    syncModeUI();
    renderRollCount();
    renderPoints();
    renderRecent();
    renderClosedToday();
    showState('empty');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
