/* ============================================================================
   우리가족포털 V29 · 아빠(상국) 교대근무표 — 상국포털과 같은 28일 주기 계산 정본
   ----------------------------------------------------------------------------
   2026-12-24 상국 님:
     "상국포털에 있는 내 근무표를 우리가족포탈에서도 동일하게 볼 수 있도록 하자.
      일정은 빼고 근무표만 보이게 하고 공유버튼으로 카톡이나 메시지 공유도 바로
      가능하게 만들자"

   · 계산은 상국포털(js/04-live-search.js getShiftBaseState·getShiftState,
     js/19-commute-v39.js moveKindOf·startFor·leavePlanFor, ShiftPattern.java)과
     한 줄도 다르지 않게 옮겼다.
       - 기준일 2026-11-16(월) = 근무 1일차, 28일(4주) 주기
         근무4(0..3) → 휴식5(4..8) → 근무5(9..13) → 휴식4(14..17) → 근무5(18..22) → 휴식5(23..27)
       - 상주형: 근무 첫날만 출근(월·화 08:30, 수·목·금 08:00), 2일차~ 부대 상주,
         휴식 첫날이 퇴근일(월~목 17:30, 금 16:00)
   · 개인 일정·캘린더·메모·재테크·블로그 데이터는 읽지도, 보여 주지도 않는다.
   · 화면: '일정 > 근무·등교' 패널 맨 위 카드(#famShiftCard)
           + 홈 대시보드 한 줄 요약(v25_home.js '아빠 근무표' 행 → 1탭에 이 카드)
   · 공유: 📤 공유 시트 → 카톡·앱 / 문자(SMS) / 복사
       - Android 앱(work/FamilyPortalApp v1.2.5+) window.FamilyShare.shareText
       - 일반 브라우저 navigator.share
       - sms: 링크는 앱의 shouldOverrideUrlLoading 이 문자 앱으로 넘긴다
   · 직링크(2026-12-24 V30): https://simsangguk-jpg.github.io/family/?view=shift
       (?view=shift · ?tab=shift · #shift) 로 들어오면 로그인을 거쳐 1회 자동으로
       '일정 > 근무·등교 > 아빠 근무표(#famShiftCard)'를 열고 맨 위로 스크롤한다.
       - sessionStorage 1회성 깃발 → 로그인 화면을 거친 뒤에도 이어진다
       - 연 뒤에는 깃발·주소를 정리해 탭을 옮기거나 새로고침해도 다시 튀지 않는다
       - Android 앱(v1.2.6+)은 window.FAMSHIFT.open() 을 부른다
   ========================================================================== */
(function (global) {
  'use strict';
  if (global.__FAMSHIFT28) return;
  global.__FAMSHIFT28 = true;

  var DOC_ = document;
  var ANCHOR_DEFAULT = '2026-11-16';       /* 상국포털 SHIFT_ANCHOR · ShiftPattern.ANCHOR */
  var CYCLE_DAYS = 28;
  var OV_KEY = 'sg_shift_overrides_v1';    /* 상국포털과 같은 키(근무/휴식/휴가 개별 지정) */
  var WD = ['일', '월', '화', '수', '목', '금', '토'];

  var viewY = 0, viewM = 0;                 /* 달력에 보여 주는 달 (월: 0~11) */
  var booted = false;

  /* ---------------------------------------------------------------- 날짜 도구 */
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function clearDate(dt) { return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()); }
  function addDays(dt, n) { var x = clearDate(dt); x.setDate(x.getDate() + n); return x; }
  function ymd(dt) { return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate()); }
  function md(dt) { return (dt.getMonth() + 1) + '/' + dt.getDate(); }
  function mdWd(dt) { return md(dt) + '(' + WD[dt.getDay()] + ')'; }
  function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  /* ---------------------------------------------------------------- 기준일 */
  /* 기준일은 우리가족포털 '출근·방학 설정'(v9.shiftCfg.anchor)이 있으면 그 값을,
     없으면 상국포털 기준일(2026-11-16)을 쓴다. 주기(28일)는 상국포털 규칙 고정. */
  function anchorStr() {
    try {
      var D = (global.FAM && global.FAM.doc) ? global.FAM.doc() : null;
      var a = D && D.v9 && D.v9.shiftCfg && D.v9.shiftCfg.anchor;
      if (a && /^\d{4}-\d{2}-\d{2}$/.test(String(a).slice(0, 10))) return String(a).slice(0, 10);
    } catch (e) { }
    return ANCHOR_DEFAULT;
  }
  function anchorDate() {
    var p = anchorStr().split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  /* ---------------------------------------------------------------- 계산 (상국포털 정본) */
  /* getShiftBaseState 와 동일 — 28일 주기 기본 계산 */
  function baseState(dt) {
    var d = clearDate(dt);
    var diff = Math.round((d - anchorDate()) / 86400000);
    var idx = ((diff % CYCLE_DAYS) + CYCLE_DAYS) % CYCLE_DAYS;
    if (idx < 4) return { isWork: true, label: '근무', dayInBlock: idx + 1, blockLen: 4 };
    if (idx < 9) return { isWork: false, label: '휴식', dayInBlock: idx - 3, blockLen: 5 };
    if (idx < 14) return { isWork: true, label: '근무', dayInBlock: idx - 8, blockLen: 5 };
    if (idx < 18) return { isWork: false, label: '휴식', dayInBlock: idx - 13, blockLen: 4 };
    if (idx < 23) return { isWork: true, label: '근무', dayInBlock: idx - 17, blockLen: 5 };
    return { isWork: false, label: '휴식', dayInBlock: idx - 22, blockLen: 5 };
  }

  function overrideOf(dt) {
    try {
      var o = JSON.parse(localStorage.getItem(OV_KEY) || '{}') || {};
      var v = o[ymd(dt)];
      if (!v) return null;
      var t = (typeof v === 'string') ? v : v.type;
      return (t === 'work' || t === 'rest' || t === 'vacation') ? t : null;
    } catch (e) { return null; }
  }

  /* getShiftState 와 동일 — 개별 지정(휴가 포함)을 덮어쓴다 */
  function stateOf(dt) {
    var d = clearDate(dt);
    var base = baseState(d);
    var ov = overrideOf(d);
    if (!ov) return { isWork: base.isWork, label: base.label, dayInBlock: base.dayInBlock, blockLen: base.blockLen, override: null };
    if (ov === 'work') {
      return { isWork: true, label: '근무', dayInBlock: base.isWork ? base.dayInBlock : 0, blockLen: base.isWork ? base.blockLen : 0, baseIsWork: base.isWork, override: 'work' };
    }
    if (ov === 'rest') {
      return { isWork: false, label: '휴식', dayInBlock: base.isWork ? 0 : base.dayInBlock, blockLen: base.isWork ? 0 : base.blockLen, baseIsWork: base.isWork, override: 'rest' };
    }
    /* 주말 휴가는 '휴가'로만 표시하고 원래 쉬는 날이면 휴식일 일차를 이어 간다(상국포털 12/12 규칙) */
    var dow = d.getDay();
    var keep = (dow === 0 || dow === 6) && !base.isWork;
    return { isWork: false, label: '휴가', dayInBlock: keep ? base.dayInBlock : 0, blockLen: keep ? base.blockLen : 0, baseIsWork: base.isWork, override: 'vacation' };
  }

  /* moveKindOf 와 동일 — in(출근일) / stay(부대 상주) / out(퇴근일) / rest(휴식) */
  function moveKind(dt) {
    var cur = stateOf(dt), prev = stateOf(addDays(dt, -1));
    if (cur.isWork && !prev.isWork) return 'in';
    if (cur.isWork && prev.isWork) return 'stay';
    if (!cur.isWork && prev.isWork) return 'out';
    return 'rest';
  }

  /* startFor 와 동일 — 월·화 08:30, 수·목·금 08:00 (그 밖은 기본 08:30) */
  function goTime(dt) {
    var w = dt.getDay();
    if (w === 3 || w === 4 || w === 5) return '08:00';
    return '08:30';
  }
  /* leavePlanFor 와 동일 — 월~목 17:30, 금 16:00 (주말은 빈 값) */
  function leaveTime(dt) {
    var w = dt.getDay();
    if (w === 5) return '16:00';
    if (w >= 1 && w <= 4) return '17:30';
    return '';
  }

  function nextWorkFrom(dt) {
    var t = clearDate(dt);
    if (moveKind(t) === 'in') return t;
    for (var i = 1; i <= 45; i++) {
      var d = addDays(t, i);
      if (moveKind(d) === 'in') return d;
    }
    return null;
  }
  function nextLeaveFrom(dt) {
    var t = clearDate(dt);
    if (moveKind(t) === 'out') return t;
    for (var i = 1; i <= 45; i++) {
      var d = addDays(t, i);
      if (moveKind(d) === 'out') return d;
    }
    return null;
  }

  /* calcMonthStats 와 동일 — 주말 휴가는 연가(휴가) 일수에 넣지 않고 휴식으로 센다 */
  function monthStats(y, m) {
    var days = new Date(y, m + 1, 0).getDate();
    var work = 0, rest = 0, vac = 0;
    for (var d = 1; d <= days; d++) {
      var dt = new Date(y, m, d);
      var st = stateOf(dt);
      if (st.override === 'vacation') {
        var dow = dt.getDay();
        if (dow === 0 || dow === 6) rest++; else vac++;
      } else if (st.isWork) work++; else rest++;
    }
    return { work: work, rest: rest, vac: vac };
  }

  /* 이번 달 근무·휴식 구간 (월 안에서 잘라 목록으로) */
  function monthRanges(y, m) {
    var days = new Date(y, m + 1, 0).getDate();
    var out = [], cur = null;
    for (var d = 1; d <= days; d++) {
      var dt = new Date(y, m, d);
      var st = stateOf(dt);
      var key = st.override === 'vacation' ? 'vac' : (st.isWork ? 'work' : 'rest');
      if (!cur || cur.key !== key) {
        cur = { key: key, label: key === 'work' ? '근무' : (key === 'rest' ? '휴식' : '휴가'), a: dt, b: dt, n: 1 };
        out.push(cur);
      } else { cur.b = dt; cur.n++; }
    }
    return out.map(function (r) {
      var range = sameDay(r.a, r.b) ? mdWd(r.a) : (mdWd(r.a) + '~' + mdWd(r.b));
      return range + ' ' + r.label + ' (' + r.n + '일)';
    });
  }

  function todayLine(today, st, mk) {
    var ico = st.override === 'vacation' ? '🔵' : (st.isWork ? '🔴' : '🟢');
    var lbl = st.override === 'vacation' ? '휴가' : (st.isWork ? '근무' : '휴식');
    var cnt = st.blockLen ? (' ' + st.dayInBlock + '/' + st.blockLen + '일차') : '';
    var kind = mk === 'in' ? (' · 🚗 출근일 ' + goTime(today))
      : mk === 'stay' ? ' · 🏕️ 부대 상주'
        : mk === 'out' ? (' · 🏠 퇴근일' + (leaveTime(today) ? ' ' + leaveTime(today) : ''))
          : '';
    return '오늘 ' + mdWd(today) + ' · ' + ico + ' ' + lbl + cnt + kind;
  }

  /* ---------------------------------------------------------------- 공유 글 */
  function shareTitle(y, m) { return '[심상국 근무표 · ' + y + '년 ' + m + '월]'; }

  /* y=연도, m=1~12월 */
  function shareText(y, m) {
    var mi = m - 1;                     /* 내부 monthStats·monthRanges 는 0~11 */
    var today = clearDate(new Date());
    var st = stateOf(today), mk = moveKind(today);
    var L = [];
    L.push(shareTitle(y, m));
    L.push('');
    L.push(todayLine(today, st, mk));
    var nw = nextWorkFrom(today), nl = nextLeaveFrom(today);
    if (nw) L.push((moveKind(today) === 'in' ? '🚗 오늘 출근 ' : '🚗 다음 출근 ') + mdWd(nw) + ' ' + goTime(nw));
    if (nl) L.push((mk === 'out' ? '🏠 오늘 퇴근 ' : '🏠 다음 퇴근 ') + mdWd(nl) + (leaveTime(nl) ? ' ' + leaveTime(nl) : ''));
    L.push('');
    var s = monthStats(y, mi);
    L.push('[' + m + '월] 근무 ' + s.work + '일 · 휴식 ' + s.rest + '일' + (s.vac ? ' · 휴가 ' + s.vac + '일' : ''));
    monthRanges(y, mi).forEach(function (r) { L.push('· ' + r); });
    L.push('');
    L.push('※ 개인 일정은 제외한 근무표입니다.');
    L.push('바로 보기: ' + DEEP_URL);
    return L.join('\n');
  }

  /* ---------------------------------------------------------------- 공유·복사 */
  function toast(msg) {
    try { if (global.FAM && global.FAM.toast) { global.FAM.toast(msg); return; } } catch (e) { }
    try {
      var t = DOC_.getElementById('toast');
      if (t) { t.textContent = msg; t.classList.add('show'); setTimeout(function () { t.classList.remove('show'); }, 2200); }
    } catch (e2) { }
  }

  function copyText(text) {
    function fb() {
      var ta = DOC_.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      DOC_.body.appendChild(ta);
      try { ta.select(); } catch (e) { }
      var ok = false;
      try { ok = DOC_.execCommand('copy'); } catch (e2) { ok = false; }
      try { DOC_.body.removeChild(ta); } catch (e3) { }
      toast(ok ? '📋 근무표 텍스트를 복사했어요' : '복사하지 못했어요 — 미리보기를 길게 눌러 복사해 주세요');
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { toast('📋 근무표 텍스트를 복사했어요'); }, fb);
        return;
      }
    } catch (e) { }
    fb();
  }

  /* 카톡·앱으로 공유 — 앱 브리지(FamilyShare) → 브라우저 navigator.share → 복사 폴백 */
  function shareNative(title, text) {
    var bridge = global.FamilyShare || null;
    if (bridge && typeof bridge.shareText === 'function') {
      try { bridge.shareText(title, text); return 'bridge'; } catch (e) { }
    }
    if (navigator.share) {
      try {
        navigator.share({ title: title, text: text }).then(function () { }, function () { });
        return 'web';
      } catch (e2) { }
    }
    copyText(text);
    toast('공유 기능이 없어 텍스트를 복사했어요 — 카톡·문자에 붙여넣어 주세요');
    return 'copy';
  }

  /* 문자(SMS) — 앱 브리지(FamilyShare.smsText) → sms: 링크(앱 WebView 가 문자 앱으로 넘김) */
  function sendSms(text) {
    var bridge = global.FamilyShare || null;
    if (bridge && typeof bridge.smsText === 'function') {
      try { bridge.smsText(text); return 'bridge'; } catch (e) { }
    }
    try { global.location.href = 'sms:?body=' + encodeURIComponent(text); return 'url'; } catch (e2) { }
    copyText(text);
    return 'copy';
  }

  function openShareSheet() {
    if (!global.FAM || !global.FAM.openSheet) return;
    var y = viewY, m = viewM + 1;
    var text = shareText(y, m);
    var html = '<h3>📤 근무표 공유</h3>' +
      '<div class="sdesc">카카오톡·문자로 바로 보내거나 복사해서 붙여넣을 수 있어요. 개인 일정은 들어가지 않아요.</div>' +
      '<pre class="fs-preview" id="fsPreview">' + esc(text) + '</pre>' +
      '<div class="fs-sheet-btns">' +
      '<button type="button" class="fs-sb primary" data-fs-share="native">💬 카톡·앱으로 공유</button>' +
      '<button type="button" class="fs-sb" data-fs-share="sms">✉️ 문자(SMS) 보내기</button>' +
      '<button type="button" class="fs-sb" data-fs-share="copy">📋 텍스트 복사</button>' +
      '</div>' +
      '<button type="button" class="btn ghost" data-sheet-close style="margin-top:8px">닫기</button>';
    global.FAM.openSheet(html);
  }

  /* ---------------------------------------------------------------- 화면 */
  function todayShort(today, st, mk) {
    var lbl = st.override === 'vacation' ? '휴가' : (st.isWork ? '근무' : '휴식');
    var s = lbl + (st.blockLen ? ' ' + st.dayInBlock + '/' + st.blockLen + '일차' : '');
    if (mk === 'in') s += ' · 출근 ' + goTime(today);
    else if (mk === 'stay') s += ' · 부대 상주';
    else if (mk === 'out') s += ' · 퇴근' + (leaveTime(today) ? ' ' + leaveTime(today) : '');
    return s;
  }

  function homeSummary() {
    try {
      var today = clearDate(new Date());
      var st = stateOf(today), mk = moveKind(today);
      var s = todayShort(today, st, mk);
      /* 오늘이 출근일이면 '다음 출근'은 그 다음 근무 묶음의 첫날 */
      var nw = nextWorkFrom(mk === 'in' ? addDays(today, 1) : today);
      if (nw) s += ' · 다음 출근 ' + mdWd(nw) + ' ' + goTime(nw);
      return s;
    } catch (e) { return '근무표 보기'; }
  }

  function cellHtml(dt, today) {
    var st = stateOf(dt), mk = moveKind(dt);
    var key = st.override === 'vacation' ? 'vac' : (st.isWork ? 'work' : 'rest');
    var cls = 'fs-cell ' + key + (sameDay(dt, today) ? ' today' : '');
    var badge = key === 'vac' ? '휴가' : (key === 'work' ? '근무' : '휴식');
    var h = '<div class="' + cls + '" data-fs-day="' + ymd(dt) + '">' +
      '<span class="fs-d">' + dt.getDate() + '</span>' +
      '<span class="fs-badge">' + badge + '</span>';
    h += '<span class="fs-cnt">' + (st.blockLen ? (st.dayInBlock + '/' + st.blockLen) : '&nbsp;') + '</span>';
    if (mk === 'in') h += '<span class="fs-mv in">🚗출근</span>';
    else if (mk === 'out') h += '<span class="fs-mv out">🏠퇴근</span>';
    else h += '<span class="fs-mv"></span>';
    h += '</div>';
    return h;
  }

  function cardHtml() {
    var now = new Date();
    var today = clearDate(now);
    var st = stateOf(today), mk = moveKind(today);
    var key = st.override === 'vacation' ? 'vac' : (st.isWork ? 'work' : 'rest');
    var ico = key === 'vac' ? '🔵' : (key === 'work' ? '🔴' : '🟢');

    var y = viewY, m = viewM;
    var stats = monthStats(y, m);
    /* 오늘이 출근일·퇴근일이면 그날은 위 배지에 보이므로 '다음'은 그 다음 차례를 센다 */
    var nw = nextWorkFrom(mk === 'in' ? addDays(today, 1) : today);
    var nl = nextLeaveFrom(mk === 'out' ? addDays(today, 1) : today);

    var first = new Date(y, m, 1).getDay();
    var days = new Date(y, m + 1, 0).getDate();
    var prevDays = new Date(y, m, 0).getDate();
    var cells = '';
    for (var i = first - 1; i >= 0; i--) cells += '<div class="fs-cell dim"><span class="fs-d">' + (prevDays - i) + '</span></div>';
    for (var d = 1; d <= days; d++) cells += cellHtml(new Date(y, m, d), today);
    var total = first + days;
    var trail = (7 - (total % 7)) % 7;
    for (var t = 1; t <= trail; t++) cells += '<div class="fs-cell dim"><span class="fs-d">' + t + '</span></div>';

    var dowHtml = WD.map(function (w, i) {
      return '<span class="' + (i === 0 ? 'sun' : (i === 6 ? 'sat' : '')) + '">' + w + '</span>';
    }).join('');

    var h = '';
    h += '<div class="fs-head">' +
      '<div><div class="fs-title">🗓️ 아빠 근무표</div>' +
      '<div class="fs-sub">상국포털과 동일 · 교대근무만 (일정·메모 없음)</div></div>' +
      '<button type="button" class="fs-share-btn" data-fs-open-share>📤 공유</button>' +
      '</div>';

    h += '<div class="fs-pill ' + key + '">' +
      '<span>' + ico + ' 오늘 ' + (key === 'vac' ? '휴가' : (key === 'work' ? '근무' : '휴식')) +
      (st.blockLen ? ' ' + st.dayInBlock + '/' + st.blockLen + '일차' : '') + '</span>' +
      '<span>' + (mk === 'in' ? '🚗 출근일 ' + goTime(today) : mk === 'stay' ? '🏕️ 부대 상주' : mk === 'out' ? '🏠 퇴근일' + (leaveTime(today) ? ' ' + leaveTime(today) : '') : (key === 'vac' ? '🏖️ 휴가' : '🏠 휴식 중')) + '</span>' +
      '</div>';

    h += '<div class="fs-next">' +
      '<div>🚗 다음 출근<b>' + (nw ? (mdWd(nw) + ' ' + goTime(nw)) : '–') + '</b></div>' +
      '<div>🏠 다음 퇴근<b>' + (nl ? (mdWd(nl) + (leaveTime(nl) ? ' ' + leaveTime(nl) : '')) : '–') + '</b></div>' +
      '</div>';

    h += '<div class="fs-nav">' +
      '<button type="button" class="fs-navbtn" data-fs-nav="-1" aria-label="이전 달">◀</button>' +
      '<div class="fs-month" id="fsMonthTitle">' + y + '년 ' + (m + 1) + '월</div>' +
      '<button type="button" class="fs-navbtn" data-fs-nav="1" aria-label="다음 달">▶</button>' +
      '<button type="button" class="fs-today-btn" data-fs-today>오늘</button>' +
      '</div>';

    h += '<div class="fs-dow">' + dowHtml + '</div>';
    h += '<div class="fs-grid" id="fsGrid">' + cells + '</div>';

    h += '<div class="fs-stat">📊 ' + (m + 1) + '월 · 근무 <b>' + stats.work + '일</b> · 휴식 <b>' + stats.rest + '일</b>' +
      (stats.vac ? ' · 휴가 <b>' + stats.vac + '일</b>' : '') + '</div>';

    h += '<div class="fs-legend">' +
      '<span><i class="lg work"></i>근무</span><span><i class="lg rest"></i>휴식</span>' +
      '<span><i class="lg vac"></i>휴가</span><span><i class="lg today"></i>오늘</span>' +
      '<span>🚗 출근일(첫날)</span><span>🏠 퇴근일(휴식 첫날)</span></div>';

    h += '<div class="fs-actions">' +
      '<button type="button" class="fs-act primary" data-fs-share="native">📤 공유 (카톡·앱)</button>' +
      '<button type="button" class="fs-act" data-fs-share="sms">✉️ 문자</button>' +
      '<button type="button" class="fs-act" data-fs-share="copy">📋 복사</button>' +
      '</div>';
    return h;
  }

  function ovSig() {
    try { return localStorage.getItem(OV_KEY) || ''; } catch (e) { return ''; }
  }

  function render(force) {
    var card = DOC_.getElementById('famShiftCard');
    if (!card) return;
    var now = new Date();
    var sig = anchorStr() + '|' + ymd(now) + '|' + now.getHours() + ':' + now.getMinutes() + '|' + viewY + '|' + viewM + '|' + ovSig();
    if (!force && card.__sig === sig) return;
    card.innerHTML = cardHtml();
    card.__sig = sig;
  }

  function ensureCard() {
    if (!global.FAM || !global.FAM.doc || !global.FAM.doc() || !global.FAM.me || !global.FAM.me()) return false;
    var pane = DOC_.getElementById('pane-sched-shift');
    if (!pane) return false;
    var card = DOC_.getElementById('famShiftCard');
    if (!card) {
      card = DOC_.createElement('div');
      card.id = 'famShiftCard';
      card.className = 'card';
      card.setAttribute('role', 'region');
      card.setAttribute('aria-label', '아빠 교대근무표');
      render(true);
    }
    if (card.parentNode !== pane || pane.firstChild !== card) {
      pane.insertBefore(card, pane.firstChild);
      card.__sig = '';       /* 패널에 붙은 뒤 한 번 새로 그린다 */
      render(true);
    } else {
      render(false);
    }
    return true;
  }

  /* ---------------------------------------------------------------- 이벤트 */
  function onDocClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var nav = t.closest('[data-fs-nav]');
    if (nav) {
      var d = Number(nav.getAttribute('data-fs-nav')) || 0;
      viewM += d;
      if (viewM < 0) { viewM = 11; viewY--; }
      if (viewM > 11) { viewM = 0; viewY++; }
      render(true);
      return;
    }
    if (t.closest('[data-fs-today]')) {
      var n = new Date();
      viewY = n.getFullYear(); viewM = n.getMonth();
      render(true);
      return;
    }
    if (t.closest('[data-fs-open-share]')) {
      openShareSheet();
      return;
    }
    var sh = t.closest('[data-fs-share]');
    if (sh) {
      var kind = sh.getAttribute('data-fs-share');
      var title = shareTitle(viewY, viewM + 1);
      var text = shareText(viewY, viewM + 1);
      if (kind === 'native') shareNative(title, text);
      else if (kind === 'sms') sendSms(text);
      else if (kind === 'copy') copyText(text);
      return;
    }
  }

  /* ---------------------------------------------------------------- 스타일 */
  function style() {
    if (DOC_.getElementById('fs28style')) return;
    var s = DOC_.createElement('style');
    s.id = 'fs28style';
    s.textContent = [
      '#famShiftCard{padding:14px !important;background:#13161c !important;border:1px solid rgba(255,255,255,.08) !important;border-radius:14px !important;color:#F3F4F6 !important}',
      '#famShiftCard .fs-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}',
      '#famShiftCard .fs-title{font-size:17px;font-weight:900;color:#F3F4F6;letter-spacing:-.2px}',
      '#famShiftCard .fs-sub{font-size:11px;color:#9CA3AF;font-weight:700;margin-top:2px}',
      '#famShiftCard .fs-share-btn{flex-shrink:0;min-height:42px;padding:0 14px;border-radius:12px;border:1px solid #E5C158;background:linear-gradient(180deg,#E5C158,#D4AF37);color:#13161C;font-size:13.5px;font-weight:900;cursor:pointer}',
      '#famShiftCard .fs-pill{display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;padding:9px 11px;border-radius:10px;font-size:13px;font-weight:900;margin-bottom:6px;border:1px solid}',
      '#famShiftCard .fs-pill.work{background:#231518;color:#FCA5A5;border-color:rgba(248,113,113,.40)}',
      '#famShiftCard .fs-pill.rest{background:#132018;color:#6EE7B7;border-color:rgba(52,211,153,.40)}',
      '#famShiftCard .fs-pill.vac{background:#0E1B33;color:#93C5FD;border-color:rgba(96,165,250,.45)}',
      '#famShiftCard .fs-next{display:grid;grid-template-columns:1fr 1fr;gap:6px}',
      '#famShiftCard .fs-next>div{background:#171b22;border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:8px 10px;font-size:11.5px;font-weight:700;color:#9CA3AF;line-height:1.35}',
      '#famShiftCard .fs-next b{display:block;font-size:13.5px;font-weight:900;color:#F3F4F6;margin-top:2px}',
      '#famShiftCard .fs-nav{display:flex;align-items:center;gap:6px;margin:12px 0 8px}',
      '#famShiftCard .fs-navbtn{width:44px;height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:#1b1f27;color:#F3F4F6;font-size:17px;font-weight:900;cursor:pointer;flex-shrink:0}',
      '#famShiftCard .fs-month{flex:1;text-align:center;font-size:17px;font-weight:900;color:#F3F4F6}',
      '#famShiftCard .fs-today-btn{height:44px;padding:0 13px;border-radius:12px;border:1px solid rgba(212,175,55,.45);background:rgba(212,175,55,.14);color:#E5C158;font-size:13px;font-weight:900;cursor:pointer;flex-shrink:0}',
      '#famShiftCard .fs-dow{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin-bottom:4px}',
      '#famShiftCard .fs-dow span{text-align:center;font-size:12px;font-weight:800;color:#9CA3AF;padding:1px 0}',
      '#famShiftCard .fs-dow span.sun{color:#F87171}',
      '#famShiftCard .fs-dow span.sat{color:#60A5FA}',
      '#famShiftCard .fs-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}',
      '#famShiftCard .fs-cell{min-height:70px;border-radius:9px;border:1px solid rgba(255,255,255,.07);background:#171b22;padding:4px 1px 3px;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;line-height:1.15;overflow:hidden}',
      '#famShiftCard .fs-cell.dim{border-color:transparent;background:transparent;opacity:.22}',
      '#famShiftCard .fs-cell.work{background:#231518;border-color:rgba(248,113,113,.38)}',
      '#famShiftCard .fs-cell.rest{background:#132018;border-color:rgba(52,211,153,.30)}',
      '#famShiftCard .fs-cell.vac{background:#0E1B33;border-color:rgba(96,165,250,.50)}',
      '#famShiftCard .fs-cell.today{outline:2px solid #D4AF37;outline-offset:-2px}',
      '#famShiftCard .fs-d{font-size:15px;font-weight:900;color:#F3F4F6;padding:0 4px;border-radius:5px;line-height:1.2}',
      '#famShiftCard .fs-cell.today .fs-d{background:#D4AF37;color:#13161C}',
      '#famShiftCard .fs-badge{font-size:11.5px;font-weight:900;margin-top:1px}',
      '#famShiftCard .fs-cell.work .fs-badge{color:#FCA5A5}',
      '#famShiftCard .fs-cell.rest .fs-badge{color:#6EE7B7}',
      '#famShiftCard .fs-cell.vac .fs-badge{color:#93C5FD}',
      '#famShiftCard .fs-cnt{font-size:10.5px;font-weight:800;color:#D1D5DB}',
      '#famShiftCard .fs-mv{display:block;min-height:13px;font-size:9.5px;font-weight:900;line-height:13px;padding:0 3px;border-radius:4px;white-space:nowrap;margin-top:1px}',
      '#famShiftCard .fs-mv.in{background:rgba(212,175,55,.24);color:#E5C158}',
      '#famShiftCard .fs-mv.out{background:rgba(96,165,250,.22);color:#93C5FD}',
      '#famShiftCard .fs-stat{margin-top:9px;font-size:13px;font-weight:800;color:#D1D5DB}',
      '#famShiftCard .fs-stat b{color:#F3F4F6}',
      '#famShiftCard .fs-legend{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:7px;font-size:11px;font-weight:700;color:#9CA3AF}',
      '#famShiftCard .fs-legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:4px;vertical-align:-1px}',
      '#famShiftCard .fs-legend i.lg.work{background:#F87171}',
      '#famShiftCard .fs-legend i.lg.rest{background:#34D399}',
      '#famShiftCard .fs-legend i.lg.vac{background:#60A5FA}',
      '#famShiftCard .fs-legend i.lg.today{background:#D4AF37}',
      '#famShiftCard .fs-actions{display:grid;grid-template-columns:1.5fr 1fr 1fr;gap:6px;margin-top:11px}',
      '#famShiftCard .fs-act{min-height:48px;padding:0 6px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:#1b1f27;color:#F3F4F6;font-size:13px;font-weight:900;cursor:pointer;white-space:nowrap}',
      '#famShiftCard .fs-act.primary{border-color:#E5C158;background:linear-gradient(180deg,#E5C158,#D4AF37);color:#13161C}',
      '#famShiftCard .fs-act:active{transform:translateY(1px)}',
      '.fs-preview{margin:8px 0 10px;padding:10px 12px;max-height:34vh;overflow:auto;white-space:pre-wrap;word-break:break-word;background:#171b22;border:1px solid rgba(255,255,255,.10);border-radius:12px;color:#F3F4F6;font-family:inherit;font-size:12.5px;line-height:1.55;font-weight:600}',
      '.fs-sheet-btns{display:flex;flex-direction:column;gap:7px}',
      '.fs-sb{width:100%;min-height:50px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:#1b1f27;color:#F3F4F6;font-size:14px;font-weight:900;cursor:pointer}',
      '.fs-sb.primary{border-color:#E5C158;background:linear-gradient(180deg,#E5C158,#D4AF37);color:#13161C}',
      '@media (max-width:360px){#famShiftCard .fs-cell{min-height:64px}#famShiftCard .fs-mv{font-size:9px}#famShiftCard .fs-act{font-size:12px}}'
    ].join('\n');
    (DOC_.head || DOC_.documentElement).appendChild(s);
  }

  /* ---------------------------------------------------------------- 직링크(딥링크)
     ?view=shift · ?tab=shift · #shift 로 들어오면 로그인을 거쳐 1회 자동으로
     '일정 > 근무·등교 > 아빠 근무표(#famShiftCard)'를 열고 맨 위로 스크롤한다.
     sessionStorage 깃발로 로그인 화면을 거친 뒤에도 이어지고, 연 뒤에는 지운다. */
  var DEEP_KEY = 'fam_shift_open_v1';
  var DEEP_URL = 'https://simsangguk-jpg.github.io/family/?view=shift';
  var pendingOpen = false;

  function deepUrlHit() {
    try {
      var loc = global.location || {};
      var sp = new URLSearchParams(loc.search || '');
      var v = String(sp.get('view') || sp.get('tab') || '').toLowerCase();
      if (v === 'shift') return true;
      var h = String(loc.hash || '').replace(/^#/, '').toLowerCase();
      if (h === 'shift') return true;
    } catch (e) { }
    return false;
  }
  function writeDeepFlag() { try { sessionStorage.setItem(DEEP_KEY, '1'); } catch (e) { } }
  function readDeepFlag() { try { return sessionStorage.getItem(DEEP_KEY) === '1'; } catch (e) { return false; } }
  function clearDeepFlag() { try { sessionStorage.removeItem(DEEP_KEY); } catch (e) { } }

  /* 주소창에서 view=shift · tab=shift · #shift 만 지운다(다른 쿼리는 보존) */
  function stripDeepUrl() {
    try {
      var h = global.history, loc = global.location;
      if (!h || !h.replaceState) return;
      var sp = new URLSearchParams(loc.search || '');
      var changed = false;
      if (String(sp.get('view') || '').toLowerCase() === 'shift') { sp.delete('view'); changed = true; }
      if (String(sp.get('tab') || '').toLowerCase() === 'shift') { sp.delete('tab'); changed = true; }
      var frag = String(loc.hash || '');
      if (frag.replace(/^#/, '').toLowerCase() === 'shift') { frag = ''; changed = true; }
      if (!changed) return;
      var qs = sp.toString();
      h.replaceState(null, '', loc.pathname + (qs ? '?' + qs : '') + frag);
    } catch (e) { }
  }

  function initDeepLink() {
    if (deepUrlHit()) {
      pendingOpen = true;
      writeDeepFlag();
      stripDeepUrl();
    } else if (readDeepFlag()) {
      /* 로그인 전 새로고침 등으로 주소는 정리됐어도 깃발이 남아 있으면 이어 간다 */
      pendingOpen = true;
    }
  }

  /* 이미 열린 화면에서 주소의 #shift·쿼리만 바뀐 경우(같은 문서 이동, 뒤로가기)도 잡는다 */
  try {
    global.addEventListener('hashchange', function () { initDeepLink(); if (pendingOpen) { try { openShift(); } catch (e) { } } });
    global.addEventListener('popstate', function () { initDeepLink(); if (pendingOpen) { try { openShift(); } catch (e) { } } });
  } catch (e) { }

  function isShiftViewOn() {
    try {
      var v = DOC_.getElementById('view-sched');
      if (!v || v.classList.contains('hidden')) return false;
      var p = DOC_.getElementById('pane-sched-shift');
      if (!p || !p.classList.contains('on')) return false;
      return !!DOC_.getElementById('famShiftCard');
    } catch (e) { return false; }
  }

  function paintShiftPaneOnly() {
    var pane = DOC_.getElementById('pane-sched-shift');
    if (!pane || !pane.parentNode) return;
    Array.prototype.forEach.call(pane.parentNode.children, function (ch) {
      if (ch.classList && ch.classList.contains('pane')) ch.classList.toggle('on', ch === pane);
    });
  }

  function scrollShiftTop() {
    function top() {
      try { global.scrollTo({ top: 0, left: 0, behavior: 'auto' }); }
      catch (e) { try { global.scrollTo(0, 0); } catch (e2) { } }
    }
    top();
    setTimeout(top, 80);
    setTimeout(top, 260);
  }

  /* '일정 > 근무·등교 > 아빠 근무표'로 이동한다. 로그인 전·화면 준비 전이면 false */
  function openShift() {
    if (!ensureCard()) return false;
    var nav = global.FAMNAV;
    var ok = false;
    if (nav && typeof nav.go === 'function') {
      try {
        if (nav.tab && nav.tab() === 'sched' && nav.item && nav.item() === 'shift' && isShiftViewOn()) ok = true;
      } catch (e) { }
      if (!ok) {
        try { nav.go('sched', 'shift'); } catch (e2) { }
        ok = isShiftViewOn();
      }
      /* v10 내비게이션이 아직 준비 전이면 다음 tick 에 다시 시도한다 */
      if (!ok) return false;
    } else {
      try { if (global.FAM && global.FAM.view) global.FAM.view('sched'); } catch (e3) { }
      paintShiftPaneOnly();
      ok = isShiftViewOn();
      if (!ok) return false;
    }
    ensureCard();
    render(true);
    scrollShiftTop();
    pendingOpen = false;
    clearDeepFlag();
    return true;
  }

  /* ---------------------------------------------------------------- 시작 */
  function tick() {
    if (!booted) {
      if (!global.FAM || !global.FAM.doc || !global.FAM.doc() || !global.FAM.me || !global.FAM.me()) return;
      booted = true;
      style();
      if (!viewY) { var n = new Date(); viewY = n.getFullYear(); viewM = n.getMonth(); }
      DOC_.addEventListener('click', onDocClick, false);
    }
    try { ensureCard(); } catch (e) { }
    if (pendingOpen) { try { openShift(); } catch (e) { } }
  }

  initDeepLink();
  setInterval(tick, 800);
  if (DOC_.readyState === 'loading') DOC_.addEventListener('DOMContentLoaded', tick); else tick();
  setInterval(function () { try { if (booted) render(false); } catch (e) { } }, 30000);

  /* 공개 API — 테스트·다른 모듈(홈 한 줄 요약)용 */
  global.FAMSHIFT = {
    anchor: anchorStr,
    base: baseState,
    state: stateOf,
    moveKind: moveKind,
    goTime: goTime,
    leaveTime: leaveTime,
    nextWork: nextWorkFrom,
    nextLeave: nextLeaveFrom,
    monthStats: monthStats,
    monthRanges: monthRanges,
    shareTitle: shareTitle,
    shareText: shareText,
    homeSummary: homeSummary,
    openShare: openShareSheet,
    open: openShift,
    deepLink: DEEP_URL,
    render: function () { render(true); },
    view: function (y, m) { if (y) { viewY = y; viewM = m; render(true); } return [viewY, viewM]; },
    refresh: tick
  };
})(window);
