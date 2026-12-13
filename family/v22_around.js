/* ============================================================================
   우리가족포털 V22 · 🧭 "뭐할까?" — 내 위치 기준 주변 장소 바로 찾기
   ----------------------------------------------------------------------------
   상국 님 요청(2026-12-01): "내 위치 기준으로 지금 실제로 영업하는 맛집·놀거리를
   후기 검증까지 해서 추천해 주고, 지도 바로가기까지 붙여 줘."

   ① 배너(#v22AroundBanner) — 홈 맨 위. 빠른 질문 칩 4개 + 자유 질문 입력 + 📍 내 위치로 찾기.
   ② 위치 — navigator.geolocation → 없으면 가족포털에 이미 올라온 내 위치(DOC.live) →
      마지막으로 성공한 좌표(localStorage). 동·시 이름은 Nominatim 역지오코딩(없으면
      BigDataCloud)으로 "파주시 다율동"처럼 표시한다.
   ③ 검색 — ㉠ Gemini + Google Search Grounding(기기 키, 실시간 웹 근거)으로 실제 영업 중인
      곳 3~5곳을 받아 온다. 근거가 없으면 만들지 않는다. ㉡ 키가 없거나 실패하면
      '직접 검증해 둔 우리 생활권 정보'(아래 PACKS, 출처 링크 포함)로 안내하고 상태를 밝힌다.
      → 없는 식당·가격을 지어내는 경로가 없다.
   ④ 카드 — 장소명·분류·거리(추정) / 후기 다각도 검증(좋았던 점·아쉬운 점) / 대표 메뉴·가격 /
      특징 / 주의 / 예상 웨이팅 / 🗺️네이버 · 🟡카카오 · 📍구글 길찾기 · 🔗상세.
   ⑤ 속도 — 외부 라이브러리 0. 결과를 localStorage(20분)에 남겨 다시 열면 즉시 표시.
   ========================================================================== */
(function (global) {
  'use strict';

  var F = null, ON = false;
  var LS_POS = 'sgf22_pos_v1';
  var LS_CACHE = 'sgf22_cache_v3';
  var TTL = 20 * 60 * 1000;
  var GEM_HOST = 'https://generativelanguage.googleapis.com/v1beta';
  var AI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3-flash-preview'];

  var st = {
    open: false, busy: false, q: '', kind: 'all',
    coords: null, label: '', mode: '', places: [], sources: [], at: 0, note: ''
  };

  function $(id) { return document.getElementById(id); }
  function d() { return F && F.doc(); }
  function me() { return F && F.me(); }
  function esc(s) { return (F && F.esc) ? F.esc(s) : String(s == null ? '' : s); }
  function toast(m) { if (F && F.toast) F.toast(m); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }

  /* ---------------------------------------------------------------- ① 거리 */
  function meters(aLat, aLon, bLat, bLon) {
    var R = 6371000;
    var dLat = (bLat - aLat) * Math.PI / 180, dLon = (bLon - aLon) * Math.PI / 180;
    var la1 = aLat * Math.PI / 180, la2 = bLat * Math.PI / 180;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return Math.round(2 * R * Math.asin(Math.sqrt(h)));
  }
  function distText(m) {
    if (m == null || isNaN(m)) return '';
    if (m < 1000) return (Math.round(m / 50) * 50) + 'm';
    return (m / 1000).toFixed(1) + 'km';
  }
  /* 차로 이동시간 추정: 1km 미만 3분, 시내 평균 26km/h 가정 (정확한 길안내는 지도 버튼) */
  function driveMin(m) {
    if (m == null || isNaN(m)) return 0;
    var min = Math.round((m / 1000) / 26 * 60);
    return Math.max(3, min);
  }
  function distLine(p) {
    if (!st.coords || typeof p.lat !== 'number' || typeof p.lng !== 'number') return '';
    var m = meters(st.coords.lat, st.coords.lng, p.lat, p.lng);
    return { m: m, text: distText(m), min: driveMin(m) };
  }

  /* ---------------------------------------------------------------- ② 위치 */
  function lastPos() {
    try {
      var j = JSON.parse(lsGet(LS_POS) || 'null');
      if (j && typeof j.lat === 'number' && typeof j.lng === 'number' && Date.now() - (j.at || 0) < 86400000) return j;
    } catch (e) { }
    return null;
  }
  function savedPos() {
    var l = (d() && d().live && d().live[me() ? me().id : '']) || null;
    if (l && typeof l.lat === 'number' && typeof l.lon === 'number') {
      return { lat: l.lat, lng: l.lon, at: l.at || 0, addr: l.addr || '', src: 'family' };
    }
    return null;
  }
  function geoNow() {
    return new Promise(function (resolve) {
      if (!navigator.geolocation) { resolve(null); return; }
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; resolve(null); } }, 9000);
      try {
        navigator.geolocation.getCurrentPosition(function (pos) {
          if (done) return; done = true; clearTimeout(t);
          resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy || 0), at: Date.now(), src: 'gps' });
        }, function () {
          if (done) return; done = true; clearTimeout(t); resolve(null);
        }, { enableHighAccuracy: true, maximumAge: 30000, timeout: 8500 });
      } catch (e) { if (!done) { done = true; clearTimeout(t); resolve(null); } }
    });
  }
  /* 시·동 이름: Nominatim(동까지 나옴) → BigDataCloud(동네 단위) */
  function labelOf(lat, lng) {
    function bdc() {
      var u = 'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat + '&longitude=' + lng + '&localityLanguage=ko';
      return fetchJson(u, 6000).then(function (j) {
        if (!j) return '';
        var city = String(j.city || j.principalSubdivision || '').replace(/(특별시|광역시|특별자치시|도)$/, '');
        var dong = String(j.locality || '').replace(/\s*동$/, '동');
        if (city && dong) return city + ' ' + dong;
        return city || dong || '';
      }).catch(function () { return ''; });
    }
    var u = 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=' + lat + '&lon=' + lng + '&accept-language=ko&zoom=18';
    return fetchJson(u, 7000).then(function (j) {
      var a = (j && j.address) || {};
      var city = String(a.city || a.county || a.province || '');
      var dong = String(a.quarter || a.neighbourhood || a.suburb || a.village || a.town || a.city_district || '');
      if (city && dong) return city + ' ' + dong;
      return city || dong || '';
    }).catch(bdc).then(function (s) { return s || bdc(); }).catch(function () { return ''; });
  }
  function fetchJson(url, ms) {
    var opt = { cache: 'no-store' };
    var ctrl = null, t = null;
    if (global.AbortController) {
      ctrl = new AbortController(); opt.signal = ctrl.signal;
      t = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, ms || 8000);
    }
    return fetch(url, opt).then(function (r) {
      if (t) clearTimeout(t);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }, function (e) { if (t) clearTimeout(t); throw e; }).then(function (raw) {
      try { return JSON.parse(raw); } catch (e) { throw new Error('JSON 아님'); }
    });
  }

  function resolvePos(force) {
    var saved = savedPos();
    if (!force && st.coords) return Promise.resolve(st.coords);
    return geoNow().then(function (g) {
      if (g) { lsSet(LS_POS, JSON.stringify({ lat: g.lat, lng: g.lng, at: g.at })); return g; }
      var lp = lastPos();
      if (lp) { lp.src = 'last'; return lp; }
      if (saved) return saved;
      /* 마지막 수단: 파주 다율동(집) — 화면에 '기준'을 정확히 밝힌다 */
      return { lat: 37.7408, lng: 126.7258, at: 0, src: 'home' };
    });
  }

  /* ---------------------------------------------------------------- ③ 질문 의도 분류 */
  function detectIntent(q) {
    var s = String(q || '').trim();
    if (/(스키|보드|스키장|눈썰매|리프트|슬로프)/.test(s)) return { intent: 'ski', kinds: ['ski'], label: '스키장' };
    if (/(바다|해수욕장|해변|바닷가|갯벌|서해|동해|오션뷰|물놀이|등대|해넘이)/.test(s)) return { intent: 'sea', kinds: ['sea'], label: '가까운 바다' };
    if (/(배\s*아|배탈|복통|위염|장염|설사|구토|속\s*안|소화|감기|열\b|기침|목\s*아|내과|이비인후과|소아과|가정의학과)/.test(s)) {
      return { intent: 'medical_internal', kinds: ['medical_internal'], label: '내과·가정의학과' };
    }
    if (/(허리|척추|디스크|어깨|무릎|관절|발목|손목|골절|신경외과|정형외과|재활|한의원|도수)/.test(s)) {
      return { intent: 'medical_spine', kinds: ['medical_spine'], label: '신경외과·정형외과' };
    }
    if (/(병원|의원|치과|피부과|안과|산부인과|비뇨기과|응급실|약국|진료|아파|아프|통증)/.test(s)) {
      return { intent: 'medical_other', kinds: ['medical_internal', 'medical_spine'], label: '가까운 병원·약국' };
    }
    var food = /(먹|맛집|점심|저녁|아침|배고|식당|국밥|고기|매콤|매운|순대|샤브|중식|짬뽕|짜장|칼국수|초밥|회|한식|분식|국수|찌개|갈비|보쌈|치킨|피자|밥)/.test(s);
    var cafe = /(카페|디저트|커피|빵|케이크|베이커리|브런치)/.test(s);
    var play = /(놀|갈 ?곳|나들이|여행|실내|바깥|체험|박물관|키즈|아이들과|아이랑|애랑|주말|산책|공원|찜질방|온천|워터파크)/.test(s);
    var out = [];
    if (food) out.push('food');
    if (cafe) out.push('cafe');
    if (play) out.push('play');
    if (!out.length) return { intent: 'general', kinds: ['general'], label: s || '주변 장소' };
    return { intent: out.length === 1 ? out[0] : 'multi', kinds: out, label: out.join('·') };
  }
  function kindsFor(q) { return detectIntent(q).kinds; }
  function keywords(q) {
    return String(q || '').split(/[\s,.·!?~]+/).filter(function (w) { return w.length >= 2; });
  }

  /* ---------------------------------------------------------------- ④ 검증해 둔 생활권 정보
     전부 실제 검색으로 확인한 값이다. 후기 요약은 여러 후기에서 공통으로 나온 것만 적었고,
     가격·영업시간은 출처를 함께 남긴다(바뀔 수 있어 카드에 '출처'를 붙인다). */
  var PACKS = [
    {
      id: 'paju', label: '파주 다율동·교하', lat: 37.7341, lng: 126.7305,
      places: [
        {
          n: '세맛원종동장터순대국 파주점', c: '순대국·수육', kind: 'food', lat: 37.73291, lng: 126.72835,
          addr: '경기 파주시 해올1길 31 102~105호',
          rate: '네이버 4.87 · 방문자 리뷰 759건(2026-10-13 조회)',
          menu: [['장터순대국', '10,000~11,000원'], ['얼큰순대국', '11,000~12,000원'], ['수육정식', '13,000~14,000원'], ['모듬수육', '30,000~33,000원']],
          good: ['12시간 우려낸 사골육수 — 잡내 없이 진하고 깔끔하다는 후기가 공통', '수육이 야들야들(매일 5번 나눠 삶음) — “질기지 않다”가 반복'],
          bad: ['정식(+3,000원)은 순대·수육 양이 적어 “단품이 낫다”는 후기', '고기만 고를 때 기름기 있는 부위가 나온다는 의견'],
          feat: ['24시간 연중무휴 · 해장·혼밥에 강함', '테이블 오더 + 벽면 큰 메뉴판', '매장 깔끔·냉방 잘 됨(여름 후기)'],
          warn: ['주차는 이타워2 지하 — 나갈 때 카운터에 말해야 4시간 무료', '새우젓 넣기 전에 간부터 확인(후기 팁)'],
          wait: { w: '평일 0~10분', e: '주말 10~20분' },
          waitNote: '평일 저녁 7시 이후에도 손님이 계속 들어오지만 회전이 빨랐다는 후기',
          tags: ['국물', '해장', '24시간', '주차'],
          src: 'https://www.diningcode.com/profile.php?rid=DlrDCV9eEQSv', srcName: '다이닝코드 · 네이버 플레이스'
        },
        {
          n: '산내대장군 다율점', c: '돼지부속·모둠구이', kind: 'food', lat: 37.73488, lng: 126.73159,
          addr: '경기 파주시 해올2길 20 1층 109·110호',
          rate: '방문자 리뷰 다수 · 다율동 추천 10곳에 꼽힘',
          menu: [['한대접 모듬 600g', '31,000원'], ['껍데기', '13,000원'], ['간장버터계란밥', '3,000원'], ['어린이국수', '2,000원'], ['폭탄계란찜', '3,000원']],
          good: ['10가지 특수부위를 한 번에 — 가성비 좋다는 후기 다수', '사이드가 2,000~3,000원대라 아이 먹일 메뉴가 많다', '천장이 높고 셀프바 있어 단체·가족이 편함'],
          bad: ['생고기보다 양념이 진한 편(호불호)', '저녁 술집 분위기 — 늦은 시간엔 시끌벅적'],
          feat: ['아이동반 좋음(계란밥·어린이국수 인기)', '주차 넓음(건물 1층, 엘리베이터)', '예약·포장·단체 가능'],
          warn: ['16:00 오픈 — 점심엔 안 함', '부속은 바짝 익혀야 맛있다는 후기', '주말 19시 전 이미 만석인 날 있음'],
          wait: { w: '평일 0~10분', e: '주말 20~30분' },
          waitNote: '평일 7시 직전 방문 후기 “매장이 꽉 차 있었다”',
          tags: ['고기', '아이동반', '가성비', '주차'],
          src: 'https://m.blog.naver.com/tysbgyjh/224374878535', srcName: '네이버 블로그 후기'
        },
        {
          n: '파주흥행', c: '숙성 소고기·돼지구이', kind: 'food', lat: 37.73488, lng: 126.73159,
          addr: '경기 파주시 해올2길 20 2층 202호(채움빌딩)',
          rate: '방문자 리뷰 다수 · “고기 질 수준급” 평가',
          menu: [['소고기 세트 2인 380g', '49,000원'], ['돼지고기 세트 2인 400g', '29,000원'], ['와규 낙엽살 140g', '27,000원'], ['특등심 150g', '20,000원'], ['이베리코 꽃목살 160g', '15,000원']],
          good: ['와규 숙성육 향·부드러움이 후기 공통 장점', '마늘간장소스가 특히 좋다는 의견', '넓고 쾌적해 가족외식·단체에 적합'],
          bad: ['소고기 세트는 1인 2만원대 — 가격대가 높은 편', '월요일 휴무라 주말에 몰림'],
          feat: ['유아의자 · 단체석 · 예약', '기본 된장찌개가 푸짐하다는 후기'],
          warn: ['월요일 정기휴무(화~일 16:00~23:00)', '주차는 올리브영 뒤 지하 — 4시간 무료 등록 필요'],
          wait: { w: '평일 0~10분', e: '주말 20~30분' },
          waitNote: '주말 저녁은 예약하고 가는 편이 안전(후기)',
          tags: ['고기', '가족외식', '주차', '예약'],
          src: 'https://m.blog.naver.com/jini_happy_cam/223705329163', srcName: '네이버 블로그 후기'
        },
        {
          n: '편편집 파주다율점', c: '샤브샤브·편백찜 무한리필', kind: 'food', lat: 37.73291, lng: 126.72835,
          addr: '경기 파주시 해올1길 31 이타워2 2층',
          rate: '방문자 리뷰 다수 · “2만원 이하 코스” 평가',
          menu: [['A세트(편백찜+월남쌈+샤브) 점심', '17,500원'], ['A세트 저녁', '19,500원'], ['C세트 점심', '17,900원'], ['C세트 저녁', '19,900원']],
          good: ['한 가격에 편백찜·월남쌈·샤브를 다 먹는 구성', '야채·소스 무한리필이라 아이와도 부담 없음', '테이블 간격 넓고 깔끔하다는 후기'],
          bad: ['점심·저녁 가격이 다름(저녁 +2,000원)', '주차 2시간 30분 지원이라 길게 못 머묾'],
          feat: ['유아의자 · 대기공간 · 예약', '마무리 칼국수/죽까지 가능'],
          warn: ['주말은 예약 권장', '주차 2시간 30분 초과 시 요금'],
          wait: { w: '평일 0~10분', e: '주말 15~25분' },
          waitNote: '주말 점심 피크에 대기 있다는 후기',
          tags: ['샤브', '무한리필', '아이동반', '주차'],
          src: 'https://br202078.tistory.com/96', srcName: '티스토리 후기'
        },
        {
          n: '명향', c: '중식(탕수육·짬뽕)', kind: 'food', lat: 37.7336, lng: 126.73162,
          addr: '경기 파주시 목동동 939-1 산내프라자 101호',
          rate: '평점 4.7/5.0(리뷰 18건, 주민 블로그)',
          menu: [['짬뽕', '8,000~9,000원'], ['짜장면', '7,000~8,000원'], ['탕수육', '18,000~25,000원']],
          good: ['탕수육 튀김 얇고 고기 부드럽다 — “상위권” 평가', '사골 베이스 짬뽕 국물이 독특하고 깊다', '주문 즉시 조리라 면발 탄력이 살아 있다'],
          bad: ['즉석 조리라 손님 많을 때 대기가 생김', '가격은 동네 중식 평균보다 조금 높은 편'],
          feat: ['주차 산내프라자 건물', '가족 단위 방문 많음'],
          warn: ['점심 피크엔 조리 대기 있음', '메뉴 가격은 매장 확인 필요'],
          wait: { w: '평일 5~15분', e: '주말 15~25분' },
          waitNote: '“미리 만들어 두지 않는다”는 조리 방식 — 주문 후 대기',
          tags: ['중식', '탕수육', '아이동반'],
          src: 'https://myblog69264.tistory.com/2', srcName: '산내마을 주민 블로그'
        },
        {
          n: '투썸플레이스 파주다율점', c: '카페·디저트', kind: 'cafe', lat: 37.73291, lng: 126.72835,
          addr: '경기 파주시 해올1길 31 120~124호',
          rate: '다이닝코드 4.7(5명) · “매장 크고 조용” 후기',
          menu: [['아메리카노', '4,500~5,000원'], ['케이크·디저트', '6,000~8,000원'], ['커뮤니티룸(5인 이상)', '예약제']],
          good: ['매장이 아주 넓고 테이블 간격 넓어 아이와도 편함', '자리마다 콘센트 — 노트북·공부 OK', '23:50까지 영업(밤늦게 유용)'],
          bad: ['주말 오후엔 사람이 많아 조용한 자리 잡기 어려움', '디저트 가격대는 프랜차이즈 표준'],
          feat: ['유아의자 · 무료주차 2시간 · 단체석'],
          warn: ['매장 이용 시 2시간 주차 지원', '커뮤니티룸은 5인 이상 예약'],
          wait: { w: '평일 0~5분', e: '주말 오후 0~10분' },
          waitNote: '좌석이 많아 대기는 짧은 편(후기)',
          tags: ['카페', '아이동반', '주차', '늦게까지'],
          src: 'https://www.diningcode.com/profile.php?rid=1PjZoes2yppB', srcName: '다이닝코드'
        },
        {
          n: '읍천리382 파주다율점', c: '베이커리 카페', kind: 'cafe', lat: 37.73476, lng: 126.73174,
          addr: '경기 파주시 다율동 1045-2',
          rate: '평점 4.7(3건) · 저녁 8~9시 가장 붐빔',
          menu: [['아메리카노', '4,500원 안팎'], ['빵·구움과자', '3,000~7,000원']],
          good: ['빵 종류가 많고 매장이 넓다는 후기', '늦게까지 열어 저녁 산책 코스로 좋음'],
          bad: ['주말 저녁엔 붐벼 자리 잡기 어려움'],
          feat: ['베이커리 · 테이크아웃'],
          warn: ['영업시간은 요일별로 다름(월~금 8:00~22:30, 일 9:00~22:00)'],
          wait: { w: '평일 0~5분', e: '주말 5~15분' },
          waitNote: '토·일 21시 전후가 가장 붐빈다는 이용 패턴',
          tags: ['카페', '빵', '늦게까지'],
          src: 'https://exa.ai/library/places', srcName: '장소 정보 집계'
        },
        {
          n: '파주놀이구름', c: '실내 키즈 테마파크', kind: 'play', lat: 37.7218, lng: 126.7373,
          addr: '경기 파주시 와석순환로 500(유비파크)',
          rate: 'EBS 캐릭터 실내 놀이공원 · 파주시민 할인',
          menu: [['어린이(24개월~)', '15,000원(파주시민 12,000원)'], ['대인', '7,000원(파주시민 4,900원)'], ['24개월 미만', '무료'], ['기본 이용', '2시간(초과 10분당 1,000원)']],
          good: ['비·미세먼지 상관없이 2시간 알차게 — 영유아 만족도 높음', '수유실이 쾌적하고 천장이 높아 답답하지 않음', 'EBS 캐릭터 공연·역할놀이존이 인기'],
          bad: ['주말엔 매우 붐빔(평일 오전 추천)', '메인 볼풀장은 큰 아이 위주'],
          feat: ['24개월 미만 무료 · 파주시민 할인', '주차 가능(1주차장 빨리 참)'],
          warn: ['매월 첫째 월요일 휴관', '미끄럼방지 양말 필수', '입장 마감 17:00'],
          wait: { w: '평일 0~10분', e: '주말 15~30분' },
          waitNote: '주말 오픈런 권장(후기 다수)',
          tags: ['아이', '실내', '비오는날', '주차'],
          src: 'https://www.yugacrew.com/crewletter/best-indoor-activities-for-kids-paju', srcName: '육아크루 정리'
        },
        {
          n: '플레이월드 파주점', c: '실내 키즈 테마파크', kind: 'play', lat: 37.7152, lng: 126.6875,
          addr: '경기 파주시 문발로 233 B1(출판단지 인근)',
          rate: '1,500평 규모 · 평균 대기 10분 이내',
          menu: [['종일권', '현장 문의(시즌별 상이)'], ['운영', '10:30~19:30(매표 마감 18:00)']],
          good: ['짚라인·범퍼카·포크레인까지 있어 초등까지 만족', '단층 구조라 동선 단순, 안전요원 상주', '내부 식당 만족도 높음(부모 식사 가능)'],
          bad: ['종일권 가격이 키즈카페 중 높은 편', '주말엔 인기 기기 대기'],
          feat: ['연중무휴 · 주차 편리'],
          warn: ['미끄럼방지 양말 필수', '입장 마감은 운영 종료 1시간 30분 전'],
          wait: { w: '평일 0~5분', e: '주말 10~20분' },
          waitNote: '평일 대기 거의 없음(후기)',
          tags: ['아이', '실내', '액티비티', '주차'],
          src: 'https://www.yugacrew.com/crewletter/paju-6-year-old-outing', srcName: '육아크루 정리'
        },
        {
          n: '퍼스트가든', c: '정원·놀이시설·야경', kind: 'play', lat: 37.7341, lng: 126.7942,
          addr: '경기 파주시 탑삭골길 260',
          rate: '23개 테마정원 · 연중무휴',
          menu: [['평일 대인/소인', '10,000원 / 9,000원'], ['주말·공휴일', '12,000원 / 11,000원'], ['36개월 미만', '무료']],
          good: ['낮 정원 + 밤 조명(19시 점등)을 한 번에', '놀이기구·동물 먹이주기까지 있어 반나절 충분', '유모차로 돌기 편함'],
          bad: ['음식물 반입 금지 — 내부 식당 가격이 조금 비쌈', '주말 오후 주차 혼잡'],
          feat: ['무료 주차 · 10:00~22:00'],
          warn: ['매표 마감 21:00', '겨울 야간은 매우 추움 — 방한 준비'],
          wait: { w: '평일 0~5분', e: '주말 입장 10~20분' },
          waitNote: '평일은 한적(후기)',
          tags: ['아이', '나들이', '야경', '주차'],
          src: 'https://www.yugacrew.com/crewletter/paju-kids-places', srcName: '육아크루 정리'
        },
        {
          n: '지혜의숲 · 활판인쇄박물관', c: '실내 책문화공간', kind: 'play', lat: 37.7068, lng: 126.6869,
          addr: '경기 파주시 회동길 145(지혜의숲 지하 1층 활판인쇄박물관)',
          rate: '무료(박물관 관람료 약 4,000원)',
          menu: [['지혜의숲 입장', '무료'], ['활판인쇄박물관', '약 4,000원'], ['체험(책갈피·한지)', '프로그램별 별도']],
          good: ['천장까지 이어진 책장 — 사진·독서 모두 좋음', '무료라 부담 없고 비 오는 날 딱', '지하 활판인쇄박물관 체험이 초등에게 인기'],
          bad: ['조용한 공간이라 어린아이는 보호자 주의 필요', '주말 출판단지 도로 혼잡'],
          feat: ['실내 · 무료 · 주차(아시아출판문화정보센터)'],
          warn: ['박물관 체험은 사전 확인 권장', '잉크 묻을 수 있어 밝은 옷은 피하기'],
          wait: { w: '평일 0분', e: '주말 0~10분' },
          waitNote: '예약 없이 입장(체험만 별도)',
          tags: ['아이', '실내', '무료', '비오는날'],
          src: 'https://dongwoosmt.tistory.com/2', srcName: '파주 실내 나들이 정리'
        },
        {
          n: '국립민속박물관 파주 어린이박물관', c: '체험형 어린이박물관', kind: 'play', lat: 37.8027, lng: 126.7038,
          addr: '경기 파주시 탄현면 헤이리로 30',
          rate: '무료 · 회차당 70분 · 온라인 예약 필수',
          menu: [['관람료', '무료'], ['운영', '화~일 10:00~18:00, 1일 4회']],
          good: ['카드로 공간을 탐색하는 체험형 — 미취학 몰입도 높음', '무료인데 구성이 알차다'],
          bad: ['회차 정원이 있어 주말 예약이 빨리 마감', '월요일 휴관'],
          feat: ['실내 · 무료 · 주차'],
          warn: ['온라인 사전예약 필수', '대상 연령(2019~2023년생) 확인'],
          wait: { w: '예약제', e: '예약제(주말 마감 빠름)' },
          waitNote: '현장 대기보다 예약이 확실',
          tags: ['아이', '실내', '무료', '예약'],
          src: 'https://dongwoosmt.tistory.com/2', srcName: '파주 실내 나들이 정리'
        }
      ]
    },
    {
      id: 'yeoncheon', label: '연천 전곡', lat: 38.0245, lng: 127.0675,
      places: [
        {
          n: '명신반점', c: '중식 노포(간짜장·짬뽕)', kind: 'food', lat: 38.0223, lng: 127.0645,
          addr: '경기 연천군 전곡읍 전곡역로 61(전곡역 1번 출구 인근)',
          rate: '1972년 개업 3대째 · 식신 3.6(5)',
          menu: [['간짜장', '7,000원~'], ['매운간짜장·짬뽕밥', '8,000원~'], ['삼선짬뽕', '10,000원~'], ['탕수육 소', '10,000원~']],
          good: ['탕수육 튀김 바삭·고기 신선, 간이 짜지 않다', '짬뽕 육수가 시원하고 삼선짬뽕 깔끔', '2층 단독룸 3곳 — 단체·면회에 좋음'],
          bad: ['점심 피크엔 대기(회전은 빠름)', '주차는 매장 앞 유료(영수증 1시간)·전곡역 공영'],
          feat: ['아기의자 비치(후기) · 단체·예약·포장'],
          warn: ['11:00~20:00, 브레이크 15:30~16:30, 수요일 휴무', '주차 할인은 현장 안내 확인'],
          wait: { w: '평일 5~15분', e: '주말 15~25분' },
          waitNote: '좌석 많아 회전 빠름(후기)',
          tags: ['중식', '노포', '단체'],
          src: 'https://www.siksinhot.com/theme/magazine/10138', srcName: '식신 연천 전곡 추천'
        },
        {
          n: '초밥좋은날', c: '초밥·일식', kind: 'food', lat: 38.0249, lng: 127.0675,
          addr: '경기 연천군 전곡읍 전곡로144번길 16 1층',
          rate: '다이닝코드 4.5(7) · “예약하고 가야” 후기',
          menu: [['점심특선(짬뽕정식+초밥)', '13,000원 안팎'], ['연어롤 8피스', '15,000원 안팎'], ['모둠초밥', '18,000원 안팎']],
          good: ['횟감 두께·신선도 만족 — 가성비 좋다는 후기', '룸이 있어 가족·면회 식사에 좋음'],
          bad: ['매장 앞 주차가 몇 대 안 됨 → 전곡역 공영주차장(도보 3분)', '예약 없으면 대기 길다'],
          feat: ['예약 권장 · 룸'],
          warn: ['12:00~21:00, 브레이크 14:30~17:30, 월요일 휴무', '가격은 시즌·매장 확인 필요'],
          wait: { w: '평일 0~15분', e: '주말 20~40분' },
          waitNote: '예약 문의가 사실상 필수(후기)',
          tags: ['초밥', '면회', '예약'],
          src: 'https://www.diningcode.com/profile.php?rid=VbHlH6gYzd7A', srcName: '다이닝코드'
        },
        {
          n: '조선쌈밥', c: '쌈밥 한상', kind: 'food', lat: 38.0266, lng: 127.0656,
          addr: '경기 연천군 전곡읍 평화로 427',
          rate: '우렁이 제육쌈밥 정식 · 예약방 보유',
          menu: [['우렁이 고추장제육쌈밥', '15,000원 안팎'], ['간장제육쌈밥', '15,000원 안팎'], ['정식 구성', '제육+화덕생선구이+차돌된장찌개+돌솥밥']],
          good: ['한 상 구성이 푸짐 — 반찬 리필 요청 방식', '전곡선사박물관에서 가까워 나들이 코스'],
          bad: ['축제·주말엔 주차·대기 혼잡'],
          feat: ['넓은 주차장 · 예약방'],
          warn: ['11:00~21:00, 화요일 휴무'],
          wait: { w: '평일 0~10분', e: '주말 10~25분' },
          waitNote: '주말엔 예약 문의 권장(후기)',
          tags: ['한식', '쌈밥', '나들이'],
          src: 'https://www.siksinhot.com/theme/magazine/10138', srcName: '식신 연천 전곡 추천'
        },
        {
          n: '신라가든', c: '한우불고기·솥밥', kind: 'food', lat: 37.9784, lng: 127.0645,
          addr: '경기 연천군 청산면 평화로 335',
          rate: '블루리본 안내 다수 후기 · 룸 보유',
          menu: [['한우불고기육회정식', '20,000원대'], ['솥밥·된장찌개', '정식 구성'], ['셀프바', '무료']],
          good: ['한우불고기·육회·솥밥 구성이 알차다', '주차 넓고 룸 있어 가족 모임에 좋음'],
          bad: ['가격대가 있는 편', '주말 점심 대기'],
          feat: ['예약·포장·룸·셀프바'],
          warn: ['09:30~21:00(라스트오더 20:00)', '관광지와 멀지 않아 주말 붐빔'],
          wait: { w: '평일 0~10분', e: '주말 15~30분' },
          waitNote: '사전 예약·당일 대기 접수 후기',
          tags: ['한우', '가족모임', '주차'],
          src: 'https://www.siksinhot.com/theme/magazine/10138', srcName: '식신 연천 전곡 추천'
        }
      ]
    },
    {
      id: 'paju_med', label: '파주 다율동·운정 병원', lat: 37.7341, lng: 126.7305,
      places: [
        {
          n: '운정더편한내과의원', c: '내과·가정의학과·신경과', kind: 'medical_internal', lat: 37.7343, lng: 126.7279,
          addr: '경기 파주시 청암로 79, 504~507호 (다율동)',
          rate: '메드노트 평점 4.8 · 방문 후기 35건',
          menu: [['화요일 야간진료', '09:00~20:00'], ['월·목·금', '09:00~18:00'], ['수·토요일', '09:00~13:00'], ['내과 전문의', '2명 · 초음파·검진']],
          good: ['내과 전문의 2명 세심한 진료 · 다율동 바로 근처', '화요일 저녁 8시까지·토요일도 진료해 이용 편함'],
          bad: ['수요일은 오전 진료(13시 마감)만 운영', '주차·건물 진입 확인 필요'],
          feat: ['초음파영상진단기·골밀도검사기·건강검진'],
          warn: ['수요일 오후 휴진 · 방문 전 전화 확인 권장'],
          wait: { w: '평일 10~20분', e: '토요일 15~30분' },
          tags: ['내과', '배아픔', '복통', '감기', '다율동'],
          src: 'https://mednote.kr/hospital/53564/%EC%9A%B4%EC%A0%95%EB%8D%94%ED%8E%B8%ED%95%9C%EB%82%B4%EA%B3%BC%EC%9D%98%EC%9B%90/', srcName: '메드노트 병원정보'
        },
        {
          n: '최신내과의원', c: '내과 (위염·장염·감기)', kind: 'medical_internal', lat: 37.7340, lng: 126.7276,
          addr: '경기 파주시 청암로 75, 상상메디컬프라자 505~509호 (다율동)',
          rate: '캐시닥·메드노트 평점 4.8 · 인증 후기 36건',
          menu: [['월·화·수·금', '09:00~18:00 (점심 13~14시)'], ['목·토요일', '09:00~13:00'], ['일요일·공휴일', '10:00~14:00'], ['전화', '031-943-1010']],
          good: ['“원장님이 이야기를 잘 들어주고 설명이 쉽다”, “주사를 안 아프게 놓는다” 후기 다수', '주말(토·일)·공휴일에도 오전 진료 운영'],
          bad: ['점심시간(13:00~14:00) 확인 필요', '대기 인원이 몰릴 때 있음'],
          feat: ['내과 전문의 · 일요일·공휴일 진료'],
          warn: ['목요일은 오후 휴진(13시 마감) · 전화 확인 권장'],
          wait: { w: '평일 10~20분', e: '주말 15~30분' },
          tags: ['내과', '위염', '장염', '식도염', '배탈', '일요일진료'],
          src: 'https://cashdoc.me/hospital/A2119558/%EC%B5%9C%EC%8B%A0%EB%82%B4%EA%B3%BC%EC%9D%98%EC%9B%90', srcName: '캐시닥 후기'
        },
        {
          n: '야당연세내과의원', c: '내과', kind: 'medical_internal', lat: 37.7131, lng: 126.7606,
          addr: '경기 파주시 경의로 1080, 명동프라자 301호 (야당동)',
          rate: '캐시닥 평점 4.8 · 후기 43건',
          menu: [['화요일', '09:00~19:00'], ['토요일', '진료 운영'], ['위치', '야당역 150m 인근']],
          good: ['의사·간호사가 친절하고 설명이 자세하다는 후기', '야당역 바로 앞이라 접근성 좋음'],
          bad: ['환자가 많아 대기시간이 길 수 있음'],
          feat: ['야당역 인근 · 평일·토요일 진료'],
          warn: ['점심시간·접수 마감은 방문 전 확인'],
          wait: { w: '평일 15~25분', e: '주말 20~35분' },
          tags: ['내과', '운정', '야당역'],
          src: 'https://cashdoc.me/hospital/list/%EC%9A%B4%EC%A0%95-%EB%82%B4%EA%B3%BC', srcName: '캐시닥 운정 내과'
        },
        {
          n: '운정척신경외과의원', c: '신경외과·정형외과·통증', kind: 'medical_spine', lat: 37.7122, lng: 126.7595,
          addr: '경기 파주시 경의로 1066, 야당중앙타워 302·304~306호 (야당동)',
          rate: '카카오 평점 5.0 · 구글 4.5 · 네이버 리뷰 191건',
          menu: [['월~금', '09:00~19:00 (점심 13~14시)'], ['토요일', '09:00~14:00'], ['일요일', '휴진'], ['전화', '031-935-6475']],
          good: ['“원장님이 섬세하고 친절하게 진료해 목·허리 통증이 많이 좋아졌다” 후기', '예약·주차·물리치료 연계가 깔끔하다는 평'],
          bad: ['비급여 주사·도수치료는 비용 사전 확인 권장'],
          feat: ['신경외과·정형외과·마취통증의학과·재활 · 야당역 1번 출구 195m'],
          warn: ['당일 예약·접수 마감 시간 전화 확인'],
          wait: { w: '평일 10~20분', e: '토요일 15~30분' },
          tags: ['허리', '신경외과', '목통증', '디스크', '야당'],
          src: 'https://www.orthoguidekr.com/paju-car-accident', srcName: '파주 병원 비교'
        },
        {
          n: '운정바른정형외과의원', c: '정형외과·척추·관절·통증', kind: 'medical_spine', lat: 37.7340, lng: 126.7276,
          addr: '경기 파주시 청암로 75, 상상메디컬프라자 501~504호 (다율동)',
          rate: '메드노트 평점 4.9 · 방문 후기 48건',
          menu: [['월요일 야간', '09:00~20:00'], ['화~금', '09:00~19:00'], ['토요일', '09:00~14:00'], ['도수치료 참고', '9~15만 / 충격파 8~10만']],
          good: ['“원장님 설명이 상세하고 직원이 친절하다” 평가 다수', '다율동 바로 옆 건물 + C-arm 신경치료·도수재활센터 보유'],
          bad: ['비급여 치료 전 비용 안내 확인 필요'],
          feat: ['정형외과 전문의 · 척추·관절·수부·소아정형'],
          warn: ['일요일 휴진 · 접수 마감 확인'],
          wait: { w: '평일 10~20분', e: '토요일 15~25분' },
          tags: ['허리', '정형외과', '관절', '어깨', '무릎', '다율동'],
          src: 'https://mednote.kr/hospital/53569/%EC%9A%B4%EC%A0%95%EB%B0%94%EB%A5%B8%EC%A0%95%ED%98%95%EC%99%B8%EA%B3%BC%EC%9D%98%EC%9B%90/', srcName: '메드노트 병원정보'
        },
        {
          n: '운정365정형외과의원', c: '정형외과·신경외과·내과', kind: 'medical_spine', lat: 37.7219, lng: 126.7376,
          addr: '경기 파주시 청암로17번길 53, 4층 401~405호 (목동동)',
          rate: '메드노트 평점 4.9 · 방문 후기 51건',
          menu: [['월·목·금', '09:00~19:00'], ['토요일', '09:00~18:00'], ['일요일', '09:00~13:00'], ['전화', '031-937-8365']],
          good: ['“과잉 진료 없이 적정 치료하고 물리치료가 체계적이다” 후기 다수', '토·일요일 모두 진료해 주말 통증 시 유용'],
          bad: ['화·수요일 휴진 여부 반드시 전화 확인 필요'],
          feat: ['정형외과 전문의 · 엑스레이·체외충격파·도수운동클리닉'],
          warn: ['방문 전 당일 진료 여부 전화 확인 권장'],
          wait: { w: '평일 10~20분', e: '주말 15~30분' },
          tags: ['허리', '신경외과', '정형외과', '주말진료', '목동동'],
          src: 'https://mednote.kr/hospital/53561/%EC%9A%B4%EC%A0%95365%EC%A0%95%ED%98%95%EC%99%B8%EA%B3%BC%EC%9D%98%EC%9B%90/', srcName: '메드노트 병원정보'
        }
      ]
    }
  ];

  var REGIONAL_PLACES = {
    ski: [
      {
        n: '곤지암리조트 스키장', c: '수도권 스키장 · 가족·초중급 인기', kind: 'ski', lat: 37.3385, lng: 127.2951,
        addr: '경기 광주시 도척면 도척윗로 278',
        rate: '수도권 대표 스키장 · 시간제 리프트권',
        menu: [['4시간권 정상가', '주중 81,000원 / 주말 96,000원'], ['권종', '2시간·4시간·6시간 시간제'], ['개장 참고', '12월 초순 순차 개장(모바일 예약)'], ['문의', '031-8026-5780']],
        good: ['도착한 시간부터 2·4·6시간 골라 탈 수 있어 아이 컨디션 맞추기 최고', '강습자 전용 초급 슬로프 + 보호자 쉼터 분리'],
        bad: ['주말·방학 시즌엔 미리 모바일 예약을 안 하면 대기·매진 가능', '자연설보다 제설 의존 시 설질 편차'],
        feat: ['무료 주차 · 모바일 티켓 발권 · 직영 스키학교'],
        warn: ['당일 포함 7일 이내 온라인 사전 예약 권장', '방문 전 실시간 개장 슬로프·기상 확인'],
        wait: { w: '평일 한산', e: '주말 매표·리프트 15~30분' },
        src: 'https://reservation.konjiamresort.co.kr/view/guideDetail.do?num=05', srcName: '곤지암리조트 공식'
      },
      {
        n: '엘리시안 강촌 스키장', c: '전철·차량 모두 편한 스키장', kind: 'ski', lat: 37.8172, lng: 127.5880,
        addr: '강원 춘천시 남산면 북한강변길 688',
        rate: '슬로프 10면(초중급 8면) · 백양리역 직결',
        menu: [['4시간권(25/26 기준)', '대인 주중 72,000원 / 주말 85,000원'], ['소인 4시간권', '주중 58,000원 / 주말 68,000원'], ['전철', '경춘선 백양리역(무료 순환셔틀)']],
        good: ['전체 10면 중 8면이 초급·중급이라 초보자와 가족이 부담 없이 타기 좋음', '파주/서울 북부에서 외곽순환·춘천고속도로 진입이 비교적 수월'],
        bad: ['상급자용 긴 슬로프 비중은 적은 편', '주말 야간 귀가 시 경춘선·고속도로 정체 주의'],
        feat: ['직영 스키학교 · 렌탈 · 눈썰매(스노우힐&펀파크)'],
        warn: ['방문 전 개장 슬로프 수와 셔틀 시간표 확인'],
        wait: { w: '평일 0~10분', e: '주말 10~25분' },
        src: 'https://domestictravel.co.kr/ski-resorts-near-seoul/', srcName: '수도권 스키장 비교'
      },
      {
        n: '비발디파크 스키월드', c: '대규모 스키장 · 스노위랜드', kind: 'ski', lat: 37.6453, lng: 127.6819,
        addr: '강원 홍천군 서면 한치골길 262',
        rate: '구글 4.5(893) · 슬로프 10면 · 심야 운영',
        menu: [['운영시간(정상 시)', '08:00~22:30 (시즌 심야 새벽 3시)'], ['가족 놀거리', '스노위랜드(눈썰매)·오션월드·사우나'], ['문의', '1588-4888']],
        good: ['슬로프 규모가 크고 스노위랜드·숙박·식당 인프라가 한곳에 다 있음', '심야까지 운영해 체류형·당일 모두 선택 폭 넓음'],
        bad: ['파주에서 거리가 꽤 있어(약 1시간 40분~2시간) 당일치기는 일찍 출발 필요', '성수기 주말 주차·렌탈 대기 김'],
        feat: ['리프트·곤돌라·무빙워크 10기 · 서울/경기 셔틀'],
        warn: ['월요일 심야 휴장 여부 및 시즌 리프트 요금 사전 확인'],
        wait: { w: '평일 5~15분', e: '주말 20~40분' },
        src: 'https://www.sonohotelsresorts.com/vp/', srcName: '비발디파크 공식'
      },
      {
        n: '지산 포레스트 리조트', c: '대인·소인 통합요금 · 야간 스키', kind: 'ski', lat: 37.2170, lng: 127.3449,
        addr: '경기 이천시 마장면 지산로 267',
        rate: '슬로프 10면(주 7·보조 3) · 야간/심야',
        menu: [['4시간권 정상가', '주중 75,000원 / 주말 92,000원'], ['온라인 할인 시', '주중 약 56,200원 / 주말 69,000원'], ['운영', '주간 09~17시 / 야간 18:30~24시']],
        good: ['대인·소인 요금 구분을 없애 가족 계산이 단순하고 온라인 할인이 큼', '어린이 스키학교 선택지가 다양함'],
        bad: ['수도권 남부(이천)라 파주에서는 영동·수도권제2순환 이동 시간 확인 필요'],
        feat: ['초·중급 위주 넓은 슬로프 · 셔틀 운영'],
        warn: ['시즌 개장일·온라인 예매 할인율 사전 확인'],
        wait: { w: '평일 5~10분', e: '주말 15~30분' },
        src: 'https://domestictravel.co.kr/ski-resorts-near-seoul/', srcName: '수도권 스키장 비교'
      }
    ],
    sea: [
      {
        n: '강화도 동막해수욕장', c: '서해 바다 · 갯벌·해안데크·일몰', kind: 'sea', lat: 37.5936, lng: 126.4581,
        addr: '인천 강화군 화도면 해안남로 1481',
        rate: '파주에서 가장 가까운 대표 바다 · 무료 갯벌',
        menu: [['공영주차장', '1일 2,000원 (시간제한 없음)'], ['갯벌·모래놀이', '무료 · 갈매기 새우깡 체험'], ['산책', '해안 데크길 · 분오리돈대(차 3분)']],
        good: ['파주에서 차로 1시간 안팎으로 가장 부담 없이 다녀올 수 있는 바다', '공영주차장(2천원)·화장실·데크길이 깔끔하게 붙어 있어 아이와 산책하기 좋음'],
        bad: ['서해 특성상 썰물 때는 바닷물이 멀리 빠지고 갯벌이 펼쳐짐(물때 확인 필요)', '주말 오후엔 주차장 만차 빠름'],
        feat: ['밀물 때 물멍·일몰 / 썰물 때 게·갯벌 관찰'],
        warn: ['겨울 바닷바람 매우 강함(방풍 자켓 필수) · 물때표 확인 권장'],
        wait: { w: '평일 여유', e: '주말 오전 주차 권장' },
        src: 'https://okload.tistory.com/600', srcName: '동막해변 주차·이용 후기'
      },
      {
        n: '영종도 을왕리해수욕장', c: '백사장 · 솔밭 산책 · 조개구이', kind: 'sea', lat: 37.4455, lng: 126.3730,
        addr: '인천 중구 용유서로302번길 16-15',
        rate: '구글 4.4(126) · 넓은 백사장·솔숲',
        menu: [['공영주차장', '유료(최초 30분 400원대~소액)'], ['즐길거리', '넓은 모래사장 · 솔숲 산책 · 해변 카페'], ['먹거리', '칼국수 · 조개구이']],
        good: ['갯벌보다 고운 백사장이 넓게 펼쳐져 있어 “바다 보러 왔다”는 느낌이 확실함', '주변 오션뷰 대형 카페·음식점이 많아 식사까지 한 번에 해결'],
        bad: ['바다 앞 호객행위·식당 가격대는 호불호(후기 보고 선택 추천)', '주말 일몰 시간대 영종대교·해변 도로 정체'],
        feat: ['연중무휴 상시 개방 · 일몰 명소'],
        warn: ['일몰 1시간 전 도착 추천 · 방한 대비'],
        wait: { w: '평일 여유', e: '주말 오후 주차 혼잡' },
        src: 'https://exa.ai/library/places?ids=nhghx4h375p%2C4f4hrqxtty8', srcName: '을왕리해변 위치·후기'
      },
      {
        n: '영종도 선녀바위해변', c: '기암괴석 · 조용한 일몰 바다', kind: 'sea', lat: 37.4397, lng: 126.3782,
        addr: '인천 중구 선녀바위로 60 (을왕동)',
        rate: '구글 4.3(568) · 용유 3경 · 조용한 해변',
        menu: [['입장', '상시 개방 · 무료'], ['주차', '인근 노상·을왕리 공영주차장 이용'], ['포인트', '선녀바위 기암 + 낙조 사진']],
        good: ['을왕리 바로 옆인데 훨씬 한적하고 바위·파도 풍경이 멋지다는 후기', '일몰 시각에 맞춰 가면 선녀바위와 노을을 함께 담기 좋음'],
        bad: ['백사장이 크지 않고 갯바위 구간은 미끄러워 아이 주의 필요'],
        feat: ['드라이브 코스 · 조용한 산책·사진'],
        warn: ['해 질 무렵 갯바위 미끄럼 주의'],
        wait: { w: '평일 여유', e: '주말 일몰 전후 혼잡' },
        src: 'https://nagaja.kr/along/west-coast-north', srcName: '서해안 일몰 명소'
      },
      {
        n: '시흥 오이도 빨강등대 · 황새바위길', c: '방파제 산책 · 야경·전망대', kind: 'sea', lat: 37.3453, lng: 126.6873,
        addr: '경기 시흥시 오이도로 170 (정왕동)',
        rate: '바다 산책로 1.5~2.2km · 야간 전망',
        menu: [['공영주차장', '1시간 1,200원 (20시 이후 무료)'], ['산책 코스', '빨강등대·생명의나무 전망대·황새바위길'], ['등대 개방', '17:30 마감(산책로는 상시)']],
        good: ['방파제 위로 산책로가 평탄하게 잘 닦여 있어 걷기 편하고 야경·노을이 예쁨', '칼국수·조개구이집과 공영주차장이 바로 붙어 있음'],
        bad: ['모래사장에서 노는 해수욕장보다는 방파제 바다 산책 느낌', '해풍이 차가움'],
        feat: ['산책로 · 무료 전망대 · 저녁 무료 주차'],
        warn: ['방파제 경사로 아이 안전 주의'],
        wait: { w: '평일 여유', e: '주말 저녁 식당가 혼잡' },
        src: 'https://nagaja.kr/along/west-coast-north', srcName: '나가자 서해 명소'
      }
    ]
  };

  function nearestPack(lat, lng) {
    var best = null, bm = 1e9;
    for (var i = 0; i < PACKS.length; i++) {
      var m = meters(lat, lng, PACKS[i].lat, PACKS[i].lng);
      if (m < bm) { bm = m; best = PACKS[i]; }
    }
    return { pack: best, m: bm };
  }

  /* ---------------------------------------------------------------- ⑤ 검색: 의도별 검증 데이터 + 무료 실시간 지도 폴백 */
  function osmSearch(q) {
    var lat = st.coords.lat, lng = st.coords.lng;
    var dx = 0.12, dy = 0.09;
    var viewbox = (lng - dx).toFixed(4) + ',' + (lat + dy).toFixed(4) + ',' + (lng + dx).toFixed(4) + ',' + (lat - dy).toFixed(4);
    var u = 'https://nominatim.openstreetmap.org/search?format=jsonv2&accept-language=ko&limit=6&bounded=1&viewbox=' +
      encodeURIComponent(viewbox) + '&q=' + encodeURIComponent(q);
    return fetchJson(u, 7000).then(function (arr) {
      if (!(arr instanceof Array) || !arr.length) return [];
      return arr.slice(0, 5).map(function (it) {
        var name = String(it.name || (it.display_name || '').split(',')[0] || q).trim();
        var addr = String(it.display_name || '').split(',').slice(1, 5).reverse().join(' ').trim();
        return {
          n: name,
          c: String(it.type || it.category || '주변 장소').replace(/_/g, ' '),
          kind: 'place',
          lat: parseFloat(it.lat) || null,
          lng: parseFloat(it.lon) || null,
          addr: addr,
          rate: '실시간 지도 위치 검색 결과',
          menu: [],
          good: ['현재 위치 기준으로 가장 가까운 실제 등록 장소입니다'],
          bad: ['상세 후기·진료/영업시간은 지도 링크 또는 AI 키 연결 후 확인하세요'],
          feat: ['네이버·카카오·구글 지도에서 리뷰·영업상태 바로 확인'],
          warn: [],
          wait: null,
          src: '', srcName: ''
        };
      });
    }).catch(function () { return []; });
  }

  function packSearch(q, info) {
    var intent = (info && info.intent) || 'general';
    var kinds = (info && info.kinds) || kindsFor(q);
    if (intent === 'ski' || intent === 'sea') {
      var rlist = (REGIONAL_PLACES[intent] || []).slice().sort(function (a, b) {
        return meters(st.coords.lat, st.coords.lng, a.lat, a.lng) - meters(st.coords.lat, st.coords.lng, b.lat, b.lng);
      });
      st.note = '내 위치에서 가까운 검증된 ' + (intent === 'ski' ? '스키장' : '바다') + ' 목록이에요. AI 키를 넣으면 실시간 개장·후기까지 더 꼼꼼히 찾아 드려요.';
      return Promise.resolve({ places: rlist, sources: [], mode: 'pack' });
    }
    if (intent === 'medical_internal' || intent === 'medical_spine' || intent === 'medical_other') {
      var mpack = PACKS.filter(function (pk) { return pk.id === 'paju_med'; })[0];
      var mfar = meters(st.coords.lat, st.coords.lng, mpack.lat, mpack.lng) > 25000;
      if (!mfar && mpack) {
        var mlist = mpack.places.filter(function (p) { return kinds.indexOf(p.kind) >= 0; }).sort(function (a, b) {
          return meters(st.coords.lat, st.coords.lng, a.lat, a.lng) - meters(st.coords.lat, st.coords.lng, b.lat, b.lng);
        });
        st.note = '파주 다율동·운정 생활권에서 실제 후기·진료시간을 확인해 둔 ' + info.label + ' 정보예요.';
        return Promise.resolve({ places: mlist, sources: [], mode: 'pack' });
      }
      return osmSearch(info.label || q).then(function (osm) {
        st.note = '현재 위치 주변 실제 ' + (info.label || '병원') + ' 지도 검색 결과예요.';
        return { places: osm, sources: [], mode: 'pack' };
      });
    }
    if (intent === 'general') {
      return osmSearch(q).then(function (osm) {
        st.note = osm.length
          ? '현재 위치 주변 지도에서 “' + q + '” 관련 장소를 찾았어요. AI 키를 연결하면 후기·가격·영업여부까지 요약해 드려요.'
          : '“' + q + '”에 맞는 주변 정보를 찾지 못했어요. 위에서 미쁠 AI 키를 연결하면 Google 실시간 검색으로 바로 찾아 드려요!';
        return { places: osm, sources: [], mode: 'pack' };
      });
    }
    var near = nearestPack(st.coords.lat, st.coords.lng);
    var pack = near.pack, far = near.m > 30000;
    /* 맛집·카페·놀거리 전용 PACKS만 사용 (paju_med 제외) */
    if (pack.id === 'paju_med') pack = PACKS[0];
    var kw = keywords(q);
    var list = pack.places.filter(function (p) { return kinds.indexOf(p.kind) >= 0; });
    list = list.map(function (p) {
      var score = 0;
      if (kw.length) {
        var hay = (p.n + ' ' + p.c + ' ' + (p.tags || []).join(' ') + ' ' + (p.menu || []).map(function (x) { return x[0]; }).join(' '));
        kw.forEach(function (w) { if (hay.indexOf(w) >= 0) score -= 10; });
      }
      var dd = (typeof p.lat === 'number') ? meters(st.coords.lat, st.coords.lng, p.lat, p.lng) : 9e9;
      return { p: p, score: score, d: dd };
    }).sort(function (a, b) { return (a.score - b.score) || (a.d - b.d); });
    var hasSpecificFood = kw.some(function (w) { return !/^(오늘|뭐|먹지|먹고|싶어|맛집|밥|식사|점심|저녁|주변|가까운|추천|좋아|좋은|곳|어디)$/.test(w); });
    var matchedCount = list.filter(function (x) { return x.score < 0; }).length;
    if (hasSpecificFood && matchedCount === 0 && info.intent === 'food') {
      return osmSearch(q).then(function (r) {
        if (r && r.places && r.places.length) return r;
        var out0 = list.slice(0, 5).map(function (x) { return x.p; });
        st.note = pack.label + ' 생활권 기본 목록이에요(정확한 "' + q + '" 검색은 지도 버튼을 눌러 주세요).';
        return { places: out0, sources: [], mode: 'pack' };
      });
    }
    var out = list.slice(0, 5).map(function (x) { return x.p; });
    st.note = far
      ? pack.label + ' 기준이에요 — 지금 위치와 30km 이상 떨어져 있어 가까운 생활권 정보로 안내해요.'
      : pack.label + ' 생활권에서 직접 확인해 둔 정보예요(출처 링크 포함).';
    return Promise.resolve({ places: out, sources: [], mode: 'pack' });
  }

  /* ---------------------------------------------------------------- ⑥ 검색: Gemini + Google 검색 근거 */
  function sysPrompt() {
    return [
      '너는 대한민국에서 가족과 사는 사람을 돕는 AI 실시간 위치·장소·병원·나들이·맛집 추천 비서다.',
      '사용자의 질문 의도를 정확히 파악해서 그 의도에 딱 맞는 장소만 추천한다.',
      '예: 스키를 타고 싶다고 하면 오직 스키장만 추천한다(절대 음식점이나 수목원 등을 섞지 마라). 바다를 보고 싶다고 하면 가까운 해수욕장·해변·바닷가만 추천한다. 배가 아프다고 하면 가까운 내과·가정의학과만, 허리가 아프다고 하면 가까운 신경외과·정형외과만 추천한다.',
      '반드시 Google 검색 결과로 확인되는 실제 장소·사실·방문자 후기만 쓴다. 확인되지 않은 장소·가격·진료시간·영업시간은 절대 지어내지 말고 모르면 "확인 필요"라고 쓴다.',
      '후기 요약(good/bad)은 실제 방문자 리뷰에서 공통으로 나오는 장점·아쉬움만 1~2개씩 솔직하게 적는다.',
      '출력은 설명·인사·마크다운 없이 JSON 하나만. 형식:',
      '{"places":[{"name":"장소명","cat":"분류(예: 스키장/해변/내과/신경외과/한식 등)","addr":"도로명 주소","kind":"food|cafe|play|ski|sea|medical|place",',
      '"rate":"평점·리뷰 수(확인된 것만)","menu":[["핵심항목(메뉴/진료시간/리프트권/주차 등)","값"]],"good":["후기 장점"],"bad":["후기 아쉬움"],',
      '"feat":["특징"],"warn":["주의사항"],"wait":"평일/주말 예상 대기(또는 운영 팁)","link":"공식·상세 URL(있으면)","lat":0,"lng":0}]}'
    ].join('\n');
  }
  function userPrompt(q, label, at) {
    var info = detectIntent(q);
    var tm = new Date(at);
    var w = ['일', '월', '화', '수', '목', '금', '토'][tm.getDay()];
    var scopeRule = '지금 이 위치에서 차로 20~30분 안쪽, 지금 영업 중인 곳 위주로 3~5곳.';
    if (info.intent === 'ski') {
      scopeRule = '근처 20분 이내에 스키장이 없으면 현재 위치에서 차로 가장 가깝고 접근성·설질·후기가 좋은 실제 국내 스키장(수도권·강원 등 1~2.5시간 이내) 3~4곳을 거리순으로 추천. 리프트권/렌탈 가격·슬로프·운영 팁 포함. 음식점/일반 공원은 절대 넣지 마라.';
    } else if (info.intent === 'sea') {
      scopeRule = '현재 위치에서 차로 가장 가깝고 물멍·산책·일몰·후기가 좋은 실제 바다/해변(예: 강화·영종·시흥 등 1~2시간 이내) 3~4곳을 거리순으로 추천. 주차요금·물때·주의점 포함. 음식점만 단독으로 넣지 마라.';
    } else if (info.intent === 'medical_internal' || info.intent === 'medical_spine' || info.intent === 'medical_other') {
      scopeRule = '현재 위치에서 가장 가깝고 실제 방문자 후기·평점이 좋은 [' + info.label + '] 병원/의원 3~5곳을 추천. 오늘(' + w + '요일) 진료시간·전문의/장비·주차·대기 후기를 반드시 확인해 적어라. 다른 진료과나 식당을 섞지 마라.';
    } else if (info.intent === 'play') {
      scopeRule = '지금 이 위치에서 차로 30~50분 이내의 실제 인기 나들이·여행·체험 장소 3~5곳. 음식점은 넣지 마라.';
    }
    return [
      '지금 시각: ' + tm.getFullYear() + '년 ' + (tm.getMonth() + 1) + '월 ' + tm.getDate() + '일(' + w + ') ' +
        ('0' + tm.getHours()).slice(-2) + ':' + ('0' + tm.getMinutes()).slice(-2) + ' KST',
      '내 위치: ' + label + ' (위도 ' + st.coords.lat.toFixed(4) + ', 경도 ' + st.coords.lng.toFixed(4) + ')',
      '파악된 의도: ' + info.label,
      '사용자 질문: "' + q + '"',
      '조건: ' + scopeRule + ' 네이버·카카오·구글 지도에 실제로 존재하는 곳만.',
      '도로명 주소와 위도·경도를 검색 결과에서 확인해 채워라. 모르면 lat/lng 는 0으로 둬라.',
      'JSON만 출력.'
    ].join('\n');
  }
  function pickText(j) {
    var c = j && j.candidates && j.candidates[0];
    var ps = (c && c.content && c.content.parts) || [];
    var out = '';
    for (var i = 0; i < ps.length; i++) if (ps[i] && typeof ps[i].text === 'string') out += ps[i].text;
    return out.trim();
  }
  function parseJson(txt) {
    var s = String(txt || '').replace(/```json|```/g, '').trim();
    try { return JSON.parse(s); } catch (e) { }
    var a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { } }
    return null;
  }
  function aiCall(key, model, toolKey, q, label) {
    var body = {
      contents: [{ role: 'user', parts: [{ text: userPrompt(q, label, Date.now()) }] }],
      systemInstruction: { parts: [{ text: sysPrompt() }] }
    };
    if (toolKey) {
      var tools = {};
      tools[toolKey] = {};
      body.tools = [tools];
    }
    body.generationConfig = { temperature: 0.25, maxOutputTokens: 2600 };
    var init = {
      method: 'POST', cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    };
    var ctrl = null, t = null;
    if (global.AbortController) {
      ctrl = new AbortController(); init.signal = ctrl.signal;
      t = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, 22000);
    }
    return fetch(GEM_HOST + '/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key), init)
      .then(function (r) {
        if (t) clearTimeout(t);
        return r.text().then(function (raw) {
          var j = {};
          try { j = raw ? JSON.parse(raw) : {}; } catch (e) { }
          if (!r.ok) {
            var msg = (j && j.error && j.error.message) || ('HTTP ' + r.status);
            var err = new Error(String(msg).slice(0, 220));
            err.status = r.status;
            throw err;
          }
          return j;
        });
      }, function (e) {
        if (t) clearTimeout(t);
        var err = new Error(e && e.name === 'AbortError' ? '응답 시간 초과' : ('네트워크 오류: ' + ((e && e.message) || '')));
        err.status = 0;
        throw err;
      });
  }
  function aiSearch(q) {
    var key = (global.FAM9AI && global.FAM9AI.key) ? global.FAM9AI.key() : '';
    if (!key) { var e0 = new Error('AI 키 없음'); e0.noKey = true; return Promise.reject(e0); }
    /* 1차: google_search 도구를 지원하는 경우 시도, 429/400/404 시 도구 없이 최신 3.x 모델로 바로 전환 */
    var attempts = [
      { model: 'gemini-3.5-flash-lite', tool: 'google_search' },
      { model: 'gemini-3.5-flash-lite', tool: null },
      { model: 'gemini-3.6-flash', tool: null },
      { model: 'gemini-3.8-flash', tool: null },
      { model: 'gemini-3-flash-preview', tool: null }
    ];
    var i = 0;
    function next(lastErr) {
      if (i >= attempts.length) return Promise.reject(lastErr || new Error('모든 모델 실패'));
      var cur = attempts[i++];
      return aiCall(key, cur.model, cur.tool, q, st.label).then(function (j) {
        var txt = pickText(j);
        var obj = parseJson(txt);
        if (!obj || !obj.places || !obj.places.length) {
          var e = new Error('근거 있는 결과 없음'); e.empty = true; throw e;
        }
        var out = normalizeAi(obj, j);
        if (!cur.tool) st.note = 'Gemini AI 추천이에요 (실시간 영업·가격은 아래 네이버·카카오 지도로 한 번 더 확인해 주세요).';
        return out;
      }).catch(function (e) {
        return next(e);
      });
    }
    return next(null);
  }
  function normList(v, cap) {
    if (!v) return [];
    if (typeof v === 'string') v = [v];
    if (!(v instanceof Array)) return [];
    return v.map(function (x) { return String(x == null ? '' : x).trim(); })
      .filter(function (x) { return !!x; }).slice(0, cap || 3);
  }
  function normalizeAi(obj, raw) {
    var out = [];
    (obj.places || []).forEach(function (p) {
      if (!p || !p.name) return;
      var menu = [];
      (p.menu instanceof Array ? p.menu : []).forEach(function (m) {
        if (m instanceof Array && m[0]) menu.push([String(m[0]), String(m[1] == null ? '' : m[1])]);
        else if (typeof m === 'string' && m) menu.push([m, '']);
      });
      var kind = String(p.kind || '');
      if (['food', 'cafe', 'play', 'ski', 'sea', 'medical', 'medical_internal', 'medical_spine', 'place'].indexOf(kind) < 0) kind = 'place';
      out.push({
        n: String(p.name).trim(), c: String(p.cat || '').trim(), kind: kind,
        addr: String(p.addr || '').trim(), menu: menu.slice(0, 6),
        good: normList(p.good, 3), bad: normList(p.bad, 2), feat: normList(p.feat, 3), warn: normList(p.warn, 3),
        wait: { w: String(p.wait || '확인 필요'), e: '' }, waitNote: '',
        rate: String(p.rate || '').trim(), link: String(p.link || '').trim(),
        lat: typeof p.lat === 'number' ? p.lat : null, lng: typeof p.lng === 'number' ? p.lng : null,
        tags: [], ai: true
      });
    });
    var srcs = [];
    var gm = raw && raw.candidates && raw.candidates[0] && raw.candidates[0].groundingMetadata;
    var chunks = (gm && gm.groundingChunks) || [];
    chunks.forEach(function (c) {
      var w = c && c.web;
      if (w && w.uri) srcs.push({ title: String(w.title || '').slice(0, 70), uri: w.uri });
    });
    if (!out.length) { var e = new Error('결과 없음'); e.empty = true; throw e; }
    return { places: out, sources: srcs.slice(0, 6), mode: 'ai' };
  }

  /* ---------------------------------------------------------------- ⑦ 캐시 */
  function cacheKey() {
    var lat = st.coords ? st.coords.lat.toFixed(2) : '0', lng = st.coords ? st.coords.lng.toFixed(2) : '0';
    return st.q.toLowerCase().replace(/\s+/g, '') + '|' + lat + ',' + lng;
  }
  function cacheGet(k) {
    try {
      var all = JSON.parse(lsGet(LS_CACHE) || '{}');
      var c = all[k];
      if (c && Date.now() - c.at < TTL && c.places && c.places.length) return c;
    } catch (e) { }
    return null;
  }
  function cachePut(k, res) {
    try {
      var all = JSON.parse(lsGet(LS_CACHE) || '{}');
      var keys = Object.keys(all);
      if (keys.length > 6) { keys.sort(function (a, b) { return (all[a].at || 0) - (all[b].at || 0); }); delete all[keys[0]]; }
      all[k] = { at: Date.now(), places: res.places, sources: res.sources, mode: res.mode, label: st.label, q: st.q, note: st.note };
      lsSet(LS_CACHE, JSON.stringify(all));
    } catch (e) { }
  }
  function agoText(ts) {
    var s = Math.round((Date.now() - ts) / 1000);
    if (s < 60) return '방금';
    if (s < 3600) return Math.round(s / 60) + '분 전';
    return Math.round(s / 3600) + '시간 전';
  }

  /* ---------------------------------------------------------------- ⑧ 배너 */
  var DEFAULT_Q = '내 주변 맛집·놀거리';
  var CHIPS = [
    { q: '내 주변 맛집', e: '🍽️', t: '맛집' },
    { q: '조용한 카페', e: '☕', t: '카페' },
    { q: '아이랑 갈 놀거리', e: '🎡', t: '놀거리' },
    { q: '가까운 병원·약국', e: '🏥', t: '병원·약국' }
  ];
  function build() {
    var box = $('v22AroundBanner');
    if (!box) return;
    box.className = 'v22-bn';
    box.innerHTML =
      '<div class="v22-bn-top">' +
        '<span class="v22-bn-ico">🧭</span>' +
        '<div class="v22-bn-tx"><b>뭐할까?</b></div>' +
        '<button type="button" class="v22-bn-loc" data-v22="relocate"><span id="v22BnLabel">📍 내 위치</span><i>↻</i></button>' +
      '</div>' +
      '<div class="v22-bn-sub">내 위치 기준 맛집·놀거리·여행지 바로 찾기 — <em>후기까지 꼼꼼히</em></div>' +
      '<div class="v22-bn-chips">' +
        CHIPS.map(function (c) {
          return '<button type="button" data-v22="ask" data-q="' + esc(c.q) + '"><span>' + c.e + '</span>' + esc(c.t) + '</button>';
        }).join('') +
      '</div>' +
      '<div class="v22-bn-ask">' +
        '<input id="v22BnInput" type="text" maxlength="60" placeholder="예: 이번 주말 스키장, 아이랑 실내 놀거리" autocomplete="off">' +
        '<button type="button" data-v22="ask" data-q="" id="v22BnGo">찾기</button>' +
      '</div>' +
      '<div class="v22-bn-st" id="v22BnStat">질문을 누르면 지금 위치에서 찾아 드려요</div>';
    var inp = $('v22BnInput');
    if (inp) inp.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); ask(inp.value || DEFAULT_Q); }
    });
    var l = lastPos();
    if (l) setLabel('확인한 위치 · ' + agoText(l.at) + ' 기준', true);
  }
  function setLabel(main, ready) {
    var el = $('v22BnLabel');
    if (!el) return;
    el.textContent = main;
    var b = $('v22BnStat');
    if (b && ready && !b.getAttribute('data-busy')) b.textContent = '📍 ' + (st.label || '내 위치') + ' 기준으로 찾을 준비가 됐어요';
  }
  function bannerBusy(on) {
    var b = $('v22BnStat');
    if (!b) return;
    if (on) { b.setAttribute('data-busy', '1'); b.textContent = '📍 위치 확인하고 찾는 중…'; }
    else { b.removeAttribute('data-busy'); }
  }

  /* ---------------------------------------------------------------- ⑨ 결과 카드 */
  function mapLinks(p) {
    var q = encodeURIComponent(p.n + (p.addr ? ' ' + p.addr.split(' ').slice(0, 3).join(' ') : ''));
    var dest = (typeof p.lat === 'number' && typeof p.lng === 'number' && p.lat)
      ? encodeURIComponent(p.lat + ',' + p.lng)
      : encodeURIComponent(p.n);
    return {
      naver: 'https://map.naver.com/p/search/' + q,
      kakao: 'https://map.kakao.com/link/search/' + q,
      google: 'https://www.google.com/maps/dir/?api=1&destination=' + dest
    };
  }
  /* 값이 '평일 0~10분'처럼 요일을 포함해도 화면에 한 번만 나오게 */
  function noDup(v, day) {
    var s = String(v || '확인 필요').trim();
    s = s.replace(new RegExp('^' + day + '\\s*'), '');
    return s || '확인 필요';
  }
  function block(title, icon, items, cls) {
    if (!items || !items.length) return '';
    return '<div class="v22-sec ' + (cls || '') + '"><div class="v22-lbl">' + icon + ' ' + title + '</div>' +
      '<ul>' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
  }
  function cardHtml(p, i) {
    var dl = distLine(p);
    var L = mapLinks(p);
    var menu = (p.menu || []).filter(function (m) { return m && m[0]; });
    var waitTxt = (p.wait && (p.wait.w || p.wait.e))
      ? '<div class="v22-wait"><b>⏳ 예상 웨이팅</b><span>평일 ' + esc(noDup(p.wait.w, '평일')) + '</span><span>주말 ' + esc(noDup(p.wait.e, '주말')) + '</span></div>'
      : '';
    return '<article class="v22-rc" data-kind="' + esc(p.kind) + '">' +
      '<div class="v22-rc-h">' +
        '<span class="v22-rank">' + (i + 1) + '</span>' +
        '<div class="v22-rc-t">' +
          '<b>' + esc(p.n) + '</b>' +
          '<div class="v22-rc-meta"><span class="v22-cat">' + esc(p.c || '장소') + '</span>' +
            (dl ? '<span>📍 ' + dl.text + ' · 차로 약 ' + dl.min + '분</span>' : '') +
            (p.ai ? '<span class="v22-ai">AI 검색</span>' : '') +
          '</div>' +
        '</div>' +
      '</div>' +
      (p.addr ? '<div class="v22-addr">' + esc(p.addr) + '</div>' : '') +
      (p.rate ? '<div class="v22-rate">⭐ ' + esc(p.rate) + '</div>' : '') +
      ((p.good && p.good.length) || (p.bad && p.bad.length)
        ? '<div class="v22-veri">' +
            '<div class="v22-lbl">🔎 후기 다각도 검증</div>' +
            (p.good && p.good.length ? '<div class="v22-good">' + p.good.map(function (g) { return '<div>👍 ' + esc(g) + '</div>'; }).join('') + '</div>' : '') +
            (p.bad && p.bad.length ? '<div class="v22-bad">' + p.bad.map(function (g) { return '<div>💬 ' + esc(g) + '</div>'; }).join('') + '</div>' : '') +
          '</div>' : '') +
      (menu.length
        ? '<div class="v22-sec"><div class="v22-lbl">' + (
            String(p.kind || '').indexOf('medical') === 0 ? '🏥 진료시간 · 주요 안내'
            : p.kind === 'ski' ? '🎿 리프트권 · 이용 안내'
            : p.kind === 'sea' ? '🌊 주차 · 이용 팁'
            : p.kind === 'play' ? '🎟️ 이용요금 · 안내'
            : '🍴 대표 메뉴 · 가격'
          ) + '</div><div class="v22-menu">' +
            menu.map(function (m) {
              return '<div><span>' + esc(m[0]) + '</span><i></i><b>' + esc(m[1] || '확인 필요') + '</b></div>';
            }).join('') + '</div></div>' : '') +
      block('특징', '✨', p.feat) +
      block('주의할 점', '⚠️', p.warn, 'warn') +
      waitTxt +
      (p.waitNote ? '<div class="v22-waitnote">' + esc(p.waitNote) + '</div>' : '') +
      '<div class="v22-links">' +
        '<a href="' + L.naver + '" target="_blank" rel="noopener">🗺️ 네이버 지도</a>' +
        '<a href="' + L.kakao + '" target="_blank" rel="noopener">🟡 카카오맵</a>' +
        '<a class="wide" href="' + L.google + '" target="_blank" rel="noopener">📍 구글 지도 길찾기</a>' +
        (p.src || p.link ? '<a class="wide" href="' + esc(p.src || p.link) + '" target="_blank" rel="noopener">🔗 ' + esc(p.srcName || '공식·상세 정보') + '</a>' : '') +
      '</div>' +
    '</article>';
  }
  function headHtml() {
    var badge = st.mode === 'ai'
      ? '<span class="v22-badge ai">🤖 AI 실시간 검색</span>'
      : (st.mode === 'cache' ? '<span class="v22-badge ca">🕒 ' + agoText(st.at) + ' 결과</span>'
        : '<span class="v22-badge pk">📚 검증해 둔 정보</span>');
    return '<div class="v22-sh-head">' +
      '<div class="v22-sh-top">' +
        '<div class="v22-sh-loc"><b>📍 ' + esc(st.label || '내 위치') + ' 기준</b>' +
          '<small>' + esc(st.q || '지금 내 주변') + ' · ' + (st.places.length) + '곳</small></div>' +
        badge +
      '</div>' +
      '<div class="v22-sh-tools">' +
        '<button type="button" data-v22="again">🔄 다시 찾기</button>' +
        '<button type="button" data-v22="relocate">📍 위치 새로 고침</button>' +
        (st.noKey ? '<button type="button" data-v22="aikey">🔑 AI 키 연결</button>' : '') +
        '<button type="button" data-v22="close" class="x">닫기 ✕</button>' +
      '</div>' +
    '</div>';
  }
  function srcHtml() {
    if (!st.sources || !st.sources.length) return '';
    return '<div class="v22-src"><div class="v22-lbl">🔗 검색 근거 (실시간)</div>' +
      st.sources.map(function (s) {
        return '<a href="' + esc(s.uri) + '" target="_blank" rel="noopener">' + esc(s.title || s.uri) + '</a>';
      }).join('') + '</div>';
  }
  function footHtml() {
    return '<div class="v22-foot">' +
      (st.mode === 'ai'
        ? 'Google 검색 근거로 확인된 곳만 보여 드려요. 가격·영업시간은 방문 전 한 번 더 확인해 주세요.'
        : (st.note || '직접 확인해 둔 정보예요. 가격·영업시간은 바뀔 수 있어 출처를 함께 뒀어요.')) +
      '<br>거리·이동시간은 현재 위치에서의 직선거리와 평균 속도로 계산한 추정값이에요. 정확한 길은 지도 버튼을 눌러 주세요.' +
      '</div>';
  }
  function sheetOpen() {
    st.open = true;
    if (F && F.openSheet) F.openSheet('<div class="v22-sh" id="v22Sh">' + shBody() + '</div>');
  }
  function shBody() {
    if (st.busy) {
      return headHtml() +
        '<div class="v22-load">' +
          '<div class="v22-skel"></div><div class="v22-skel"></div><div class="v22-skel"></div>' +
          '<div class="v22-loadtx">' + (st.coords ? '지금 계신 곳 주변으로 실제 영업 중인 곳을 찾는 중이에요…' : '내 위치를 확인하고 있어요…') + '</div>' +
        '</div>';
    }
    if (!st.places || !st.places.length) {
      return headHtml() +
        '<div class="v22-empty">조건에 맞는 곳을 찾지 못했어요. 질문을 조금 바꾸거나 “다시 찾기”를 눌러 주세요.</div>' +
        footHtml();
    }
    return headHtml() +
      '<div class="v22-list">' + st.places.map(cardHtml).join('') + '</div>' +
      srcHtml() + footHtml();
  }
  function paint() {
    if (!st.open) return;
    var el = $('v22Sh');
    if (el) el.innerHTML = shBody();
    else if (F && F.openSheet) F.openSheet('<div class="v22-sh" id="v22Sh">' + shBody() + '</div>');
  }

  /* ---------------------------------------------------------------- ⑩ 실행 */
  function ask(q) {
    st.q = String(q || '').trim() || DEFAULT_Q;
    /* 로그인 화면에서(마운트 전) 부르면 로그인 뒤에 이어서 찾는다 */
    if (!ON) { PENDING_Q = st.q; return; }
    if ($('v22BnGo')) $('v22BnGo').textContent = '찾는 중…';
    st.busy = true; st.places = []; st.sources = []; st.mode = '';
    bannerBusy(true);
    sheetOpen();

    resolvePos(false).then(function (c) {
      st.coords = c;
      var needLabel = !st.label || c.src === 'gps' || c.src === 'last';
      return (needLabel ? labelOf(c.lat, c.lng) : Promise.resolve(st.label)).then(function (lb) {
        if (lb) st.label = lb;
        if (!st.label) st.label = c.src === 'home' ? '파주시 다율동 (집)' : '내 위치';
        if (c.src === 'last') st.label += ' (마지막 확인 위치)';
        setLabel('📍 ' + st.label, true);
        var k = cacheKey();
        var hit = cacheGet(k);
        if (hit) {
          st.places = hit.places; st.sources = hit.sources || []; st.mode = 'cache'; st.at = hit.at; st.note = hit.note || '';
          st.busy = false; bannerBusy(false); paint(); done();
          return;
        }
        return runSearch();
      });
    }).then(null, function (e) {
      /* 위치·이름 확인이 실패해도 화면이 멈추지 않게: 있는 좌표로라도 찾는다 */
      st.busy = false; bannerBusy(false);
      if (!st.coords) st.coords = { lat: 37.7408, lng: 126.7258, src: 'home' };
      if (!st.label) st.label = '내 위치';
      console.warn('V22 위치 확인 실패', e);
      return runSearch();
    });
  }
  function runSearch() {
    st.noKey = false;
    var info = detectIntent(st.q);
    return aiSearch(st.q).then(function (res) {
      st.places = res.places; st.sources = res.sources; st.mode = 'ai'; st.at = Date.now();
      cachePut(cacheKey(), res);
    }, function (e) {
      if (e && e.noKey) st.noKey = true;
      return packSearch(st.q, info).then(function (res) {
        st.places = res.places; st.sources = res.sources; st.mode = 'pack'; st.at = Date.now();
        if (e && e.noKey) st.note = (st.note ? st.note + ' ' : '') + '(🔑 위 "AI 키 연결"을 한 번만 설정하면 어떤 질문이든 Google 실시간 검색으로 바로 찾아 드려요)';
        else if (e && e.message) st.note = 'AI 실시간 검색을 못 썼어요(' + String(e.message).slice(0, 60) + '). ' + (st.note || '검증해 둔 정보로 안내해요.');
        if (!e || !e.noKey) cachePut(cacheKey(), res);
        return res;
      });
    }).then(function () {
      st.busy = false; bannerBusy(false); paint(); done();
    }, function () {
      st.busy = false; bannerBusy(false); paint(); done();
    });
  }
  function done() {
    var go = $('v22BnGo');
    if (go) go.textContent = '찾기';
    if ($('v22BnStat') && st.places.length) {
      $('v22BnStat').textContent = '📍 ' + st.label + ' · ' + st.places.length + '곳 찾았어요 (' + (st.mode === 'ai' ? '실시간 검색' : '검증 정보') + ')';
    }
  }
  function relocate() {
    st.coords = null; st.label = '';
    toast('현재 위치를 다시 확인할게요');
    ask(st.q || DEFAULT_Q);
  }

  /* ---------------------------------------------------------------- ⑪ 이벤트 */
  function onClick(ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    var el = t.closest('[data-v22]');
    if (!el) return;
    var act = el.getAttribute('data-v22');
    if (act === 'ask') {
      ev.preventDefault();
      var q = el.getAttribute('data-q');
      if (!q) { var inp = $('v22BnInput'); q = (inp && inp.value.trim()) || DEFAULT_Q; }
      ask(q);
    } else if (act === 'again') {
      ev.preventDefault();
      try { var all = JSON.parse(lsGet(LS_CACHE) || '{}'); delete all[cacheKey()]; lsSet(LS_CACHE, JSON.stringify(all)); } catch (e) { }
      st.busy = true; st.places = []; paint();
      resolvePos(false).then(function (c) { st.coords = c; return runSearch(); });
    } else if (act === 'relocate') {
      ev.preventDefault(); relocate();
    } else if (act === 'aikey') {
      ev.preventDefault();
      if (global.FAM9AI && global.FAM9AI.keySheet) {
        global.FAM9AI.keySheet('미쁠 AI 키 연결', '한 번만 저장하면 스키장·바다·병원·맛집을 Google 실시간 검색과 후기 검증으로 바로 찾아 드려요.', function () {
          ask(st.q || DEFAULT_Q);
        });
      }
    } else if (act === 'close') {
      ev.preventDefault(); st.open = false; if (F && F.closeSheet) F.closeSheet();
    }
  }

  /* ---------------------------------------------------------------- ⑫ 딥링크
     앱·위젯에서 ?act=around&q=검색어 로 열면 로그인 직후 그 검색어로 바로 찾는다.
     (이미 열려 있으면 window.FAM9AROUND.ask('검색어') / window.FAMAROUND.ask(...))
     로그인 전이면 PENDING_Q 에 담아 두었다가 mount() 뒤에 실행한다. */
  var PENDING_Q = '', DEEP_DONE = false;
  function urlQ() {
    try {
      var sp = new URLSearchParams(global.location.search || '');
      var q = sp.get('q') || sp.get('query') || '';
      var act = (sp.get('act') || '').toLowerCase();
      if (!q && act === 'around') q = DEFAULT_Q;
      return String(q || '').trim();
    } catch (e) { return ''; }
  }
  /* 한 번 찾은 검색어는 주소창에서 지워, 닫은 뒤 새로고침에 다시 뜨지 않게 한다 */
  function stripUrl() {
    try {
      var h = global.history, loc = global.location;
      if (!h || !h.replaceState) return;
      var sp = new URLSearchParams(loc.search || '');
      if (!sp.has('q') && !sp.has('query') && !sp.has('act')) return;
      sp.delete('q'); sp.delete('query'); sp.delete('act');
      var qs = sp.toString();
      h.replaceState(null, '', loc.pathname + (qs ? '?' + qs : '') + (loc.hash || ''));
    } catch (e) { }
  }
  function flushPending() {
    if (!PENDING_Q || !ON) return;
    var q = PENDING_Q; PENDING_Q = '';
    stripUrl();
    setTimeout(function () { try { ask(q); } catch (e) { console.warn('v22 deep ask', e); } }, 60);
  }
  function deepOpen() {
    if (DEEP_DONE) return;
    var q = urlQ();
    if (!q) return;
    DEEP_DONE = true;
    PENDING_Q = q;
    flushPending();
  }
  try {
    global.addEventListener('popstate', function () { DEEP_DONE = false; deepOpen(); });
    if (global.document && global.document.readyState !== 'loading') setTimeout(deepOpen, 0);
    else global.addEventListener('DOMContentLoaded', function () { setTimeout(deepOpen, 0); });
  } catch (e) { }

  /* ---------------------------------------------------------------- ⑬ 시작 */
  function mount(FAM) {
    if (ON) return;
    F = FAM; ON = true;
    build();
    pinTop();
    /* 홈 꾸미기(수동 순서)·인기순 정렬 어느 쪽이 돌아도 배너는 히어로 바로 아래에 남는다 */
    try {
      var home = $('view-home');
      if (home && global.MutationObserver) {
        var q = false;
        new MutationObserver(function () {
          if (q) return;
          q = true;
          setTimeout(function () { q = false; try { pinTop(); } catch (e) { } }, 0);
        }).observe(home, { childList: true });
      }
    } catch (e) { }
    var pos = savedPos();
    if (pos) { if (!st.label) labelOf(pos.lat, pos.lng).then(function (s) { if (s) { st.label = s; setLabel('📍 ' + s, false); } }); }
    /* ?q=… 딥링크 · 로그인 전에 눌러 둔 위젯 검색어를 이제 실행 */
    try { deepOpen(); flushPending(); } catch (e) { console.warn('v22 deep', e); }
  }
  /* 이 배너는 홈의 첫 카드로 고정한다(인기순 정렬이 내려도 항상 맨 위) */
  function pinTop() {
    var home = $('view-home'), b = $('v22AroundBanner');
    if (!home || !b || b.parentNode !== home) return;
    var hero = $('v10Hero');
    var anchor = (hero && hero.parentNode === home) ? hero.nextElementSibling : home.firstElementChild;
    if (b !== home.firstElementChild && anchor !== b) home.insertBefore(b, anchor || home.firstElementChild);
  }
  setInterval(function () {
    if (!ON && global.FAM && global.FAM.doc && global.FAM.doc() && global.FAM.me && global.FAM.me()) {
      try { mount(global.FAM); } catch (e) { console.warn('v22 mount', e); }
    }
  }, 1200);

  var prevRender = global.__FAM_RENDER;
  global.__FAM_RENDER = function () {
    if (prevRender) { try { prevRender(); } catch (e) { } }
    try { if (ON) { pinTop(); } } catch (e) { console.warn('V22 render', e); }
  };
  var prevView = global.__FAM_VIEW;
  global.__FAM_VIEW = function (v) {
    if (prevView) { try { prevView(v); } catch (e) { } }
    if (v === 'home') { try { pinTop(); } catch (e) { } }
  };

  global.addEventListener('click', onClick, true);

  global.FAMAROUND = {
    ask: ask,
    pack: function () { return PACKS; },
    state: st,
    defaultQuery: function () { return DEFAULT_Q; }
  };
  /* 앱/위젯이 부르는 이름 — 예전 이름(FAM9AROUND)도 같이 열어 둔다 */
  global.FAM9AROUND = global.FAMAROUND;
})(window);
