/* ============================================================================
   우리가족포털 V25 · 홈 슬림 대시보드 + 위치 통합 허브 + 마음·테스트 허브
   ----------------------------------------------------------------------------
   2026-12-11
   · 홈(#view-home)은 '한 줄 요약 행'만 남긴다. 줄을 누르면 v10 탭/패널로 이동.
   · 무거운 카드(출근날씨·귀가현황·디데이·명함·상벌점·매거진·사진·용돈 등)는
     각자의 탭으로 옮기거나(V12 방식: id 그대로, 자리만 이동) 홈에서 접는다.
   · 위치 관련(가족 지도·아이들 동선·뭐할까?)은 기록 > 📍 위치 한 곳에 모은다.
   · 기존 모듈의 렌더 함수·DOM id 는 건드리지 않는다. 카드가 다시 만들어져도
     이 모듈이 1~2초마다 '자리'만 맞춰 준다(발열·버벅임 없음: 텍스트 비교 후 변경).
   ========================================================================== */
(function (global) {
  'use strict';

  var DOC_ = document;
  var F = null;
  var ON = false;
  var booted = false;
  var feedCache = null;
  var quizOpen = {};
  var lastYmd = '';

  function $(id) { return DOC_.getElementById(id); }
  function d() { try { return F && F.doc(); } catch (e) { return null; } }
  function me() { try { return F && F.me(); } catch (e) { return null; } }
  function members() { try { return (F && F.members()) || []; } catch (e) { return []; } }
  function esc(s) { return F ? F.esc(s) : String(s == null ? '' : s); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function todayYmd() { var x = new Date(); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); }
  function nowMs() { return Date.now(); }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }

  function cut(s, n) {
    s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }
  function rel(ts) {
    if (!ts) return '';
    var diff = nowMs() - Number(ts);
    if (diff < 0) diff = 0;
    var m = Math.floor(diff / 60000);
    if (m < 1) return '방금';
    if (m < 60) return m + '분 전';
    var h = Math.floor(m / 60);
    if (h < 24) return h + '시간 전';
    return Math.floor(h / 24) + '일 전';
  }

  /* ── 피드(띠 운세·가족 퀴즈) 한 번만 읽어 캐시 ── */
  function loadFeed(cb) {
    if (feedCache) { cb(feedCache); return; }
    fetch('./family_feed.json?t=' + todayYmd(), { cache: 'default' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { feedCache = j || {}; cb(feedCache); })
      .catch(function () { feedCache = {}; cb(feedCache); });
  }

  /* ── 요약 계산 ─────────────────────────────────────────────── */
  function sumLoc() {
    var live = (d() && d().live) || {};
    var ids = Object.keys(live).filter(function (k) {
      var v = live[k]; return v && typeof v.lat === 'number' && (nowMs() - Number(v.at || 0)) < 3 * 3600000;
    });
    if (!ids.length) return '아직 위치를 공유한 가족이 없어요';
    var newest = 0;
    ids.forEach(function (k) { newest = Math.max(newest, Number(live[k].at || 0)); });
    return ids.length + '명 확인 · ' + rel(newest) + ' · 지도·동선 보기';
  }
  function sumWeather() {
    var b = $('briefBody');
    var t = b ? b.textContent.replace(/\s+/g, ' ').trim() : '';
    if (!t) return '출근·등교 날씨와 옷차림 보기';
    if (/브리핑이 올라오기 전|불러오는 중|준비 중/.test(t)) return '아침 브리핑 전 · 위쪽 날씨로 오늘 옷차림 확인';
    return cut(t, 52);
  }
  function sumEta() {
    var st = (d() && d().status) || {};
    var all = members();
    var home = 0, move = 0, late = 0, none = 0;
    all.forEach(function (m) {
      var s = (st[m.id] || {}).s;
      if (s === 'home') home++;
      else if (s === 'depart' || s === 'soon' || s === 'eta') move++;
      else if (s === 'late') late++;
      else none++;
    });
    var parts = [];
    if (home) parts.push(home + '명 귀가');
    if (move) parts.push(move + '명 이동 중');
    if (late) parts.push(late + '명 늦음');
    if (!parts.length) return '귀가 알림을 남겨 보세요';
    return parts.join(' · ') + (none ? ' · ' + none + '명 미등록' : '');
  }
  function sumChat() {
    var chat = (d() && d().chat) || {};
    var last = 0, n = 0, myId = (me() || {}).id;
    Object.keys(chat).forEach(function (k) {
      var c = chat[k]; if (!c) return;
      last = Math.max(last, Number(c.at || 0));
      if (c.by !== myId && (nowMs() - Number(c.at || 0)) < 12 * 3600000) n++;
    });
    var dot = $('tabChatDot');
    var badge = 0;
    if (dot && !dot.classList.contains('hidden')) badge = num(String(dot.textContent).replace(/[^0-9]/g, ''));
    if (badge > 0) return '새 메시지 ' + badge + '개 · 지금 확인';
    if (last) return '마지막 대화 ' + rel(last) + (n ? ' · 최근 ' + n + '개' : '');
    return '첫 메시지를 남겨 보세요';
  }
  function sumNotice() {
    var nt = (d() && d().notices) || {};
    var ids = Object.keys(nt).filter(function (k) { return nt[k] && !nt[k].del; });
    if (!ids.length) return '가족에게 알릴 소식을 올려 보세요';
    var pin = ids.filter(function (k) { return nt[k].pin; });
    var top = (pin[0] || ids[0]);
    return cut((pin.length ? '📌 ' : '') + (nt[top] ? nt[top].text : ''), 44);
  }
  /* V29 · 아빠(상국) 교대근무표 한 줄 요약 — 계산은 shift28.js(FAMSHIFT) 한 곳에서만 */
  function sumShift() {
    try { if (global.FAMSHIFT && global.FAMSHIFT.homeSummary) return global.FAMSHIFT.homeSummary(); } catch (e) { }
    return '상국포털과 같은 근무표 보기';
  }
  function sumCal() {
    var cal = (d() && (d().v4 || {}).cal) || {};
    var today = todayYmd();
    var ids = Object.keys(cal).filter(function (k) { return cal[k] && !cal[k].del && cal[k].d === today; });
    ids.sort(function (a, b) { return String(cal[a].time || '99:99').localeCompare(String(cal[b].time || '99:99')); });
    if (ids.length) {
      var f = cal[ids[0]];
      return '오늘 ' + ids.length + '건 · ' + (f.time ? f.time + ' ' : '') + cut(f.t || f.title || '', 22);
    }
    var plans = (d() && d().plans) || {};
    var up = Object.keys(plans).filter(function (k) { return plans[k] && !plans[k].del && Number(plans[k].when || 0) > nowMs(); });
    if (up.length) return '오늘 일정 없음 · 가족 약속 ' + up.length + '건';
    return '오늘은 등록된 일정이 없어요';
  }
  function ddayList() {
    var v9 = (d() && d().v9) || {};
    var dd = v9.ddays || {};
    var out = [];
    var now = new Date();
    var t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    Object.keys(dd).forEach(function (k) {
      var x = dd[k];
      if (!x || x.del || !x.d) return;
      var y = Number(String(x.d).slice(0, 4)), m = Number(String(x.d).slice(5, 7)), day = Number(String(x.d).slice(8, 10));
      if (!(y && m && day)) return;
      var target = new Date(y, m - 1, day);
      if (x.rep) {
        var yr = now.getFullYear();
        target = new Date(yr, m - 1, day);
        if (target.getTime() < t0) target = new Date(yr + 1, m - 1, day);
      }
      var diff = Math.round((target.getTime() - t0) / 86400000);
      if (diff < 0) return;
      out.push({ t: x.t || '기념일', diff: diff });
    });
    out.sort(function (a, b) { return a.diff - b.diff; });
    return out;
  }
  function sumDday() {
    var l = ddayList();
    if (!l.length) return '디데이를 추가해 보세요';
    var x = l[0];
    return x.t + (x.diff === 0 ? ' · 바로 오늘!' : ' · D-' + x.diff);
  }
  function sumSb() {
    if (!global.FAMSB || !global.FAMSB.score) return '상벌점·다음 달 용돈 확인';
    try {
      var m = global.FAMSB.month();
      var kids = global.FAMSB.KIDS || [];
      var parts = kids.map(function (k) {
        var s = global.FAMSB.score(m, k.id);
        return (k.nm || k.name || '아이') + ' ' + (s.total > 0 ? '+' : '') + s.total;
      });
      return parts.join(' · ') + '점';
    } catch (e) { return '상벌점·다음 달 용돈 확인'; }
  }
  function sumMoney() {
    var el = $('v17mhSub');
    var t = el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
    if (t && t !== '–') return t + ' · 기록·요청 보기';
    var md = ((d() && d().v9) || {}).moneyD || {};
    var today = todayYmd(), n = 0;
    Object.keys(md).forEach(function (mid) {
      var day = md[mid] && md[mid][today];
      if (day && day.items) n += day.items.length;
    });
    return n ? '오늘 기록 ' + n + '건 · 용돈기입장' : '날짜별 용돈기록·요청 보기';
  }
  function sumCheer() {
    var cheer = (d() && d().cheer) || {};
    var n = Object.keys(cheer).filter(function (k) { return cheer[k] && cheer[k].text; }).length;
    var mood = ((d() && d().v9) || {}).mood || {};
    var today = todayYmd();
    var mn = Object.keys(mood).filter(function (k) { return mood[k] && mood[k].ymd === today; }).length;
    var parts = [];
    if (n) parts.push('응원 ' + n + '마디');
    if (mn) parts.push('오늘 기분 ' + mn + '명');
    return parts.length ? parts.join(' · ') : '가족에게 한마디 남겨 보세요';
  }
  function sumPraise() {
    var el = $('v17PrSub');
    var t = el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
    if (t && t !== '–') return t;
    return '이번 달 칭찬 기록 보기';
  }
  function sumPhotos() {
    var ph = (d() && d().photos) || {};
    var ids = Object.keys(ph).filter(function (k) { return ph[k] && !ph[k].d; });
    if (!ids.length) return '첫 가족 사진을 올려 보세요';
    var today = 0, dObj = new Date();
    ids.forEach(function (k) {
      var x = new Date(Number(ph[k].at || 0));
      if (x.getFullYear() === dObj.getFullYear() && x.getMonth() === dObj.getMonth() && x.getDate() === dObj.getDate()) today++;
    });
    return '최근 ' + ids.length + '장' + (today ? ' · 오늘 ' + today + '장' : '') + ' · 사진첩 열기';
  }
  function sumNews() {
    var feed = feedCache || {};
    var edu = (feed.edu || []).length, loc = (feed.local || []).length, mag = (feed.magazine || []).length;
    var parts = [];
    if (edu) parts.push('교육 소식 ' + edu);
    if (loc) parts.push('나들이 ' + loc);
    if (mag) parts.push('매거진 ' + mag);
    return parts.length ? parts.join(' · ') : '학교·교육 소식과 파주 나들이';
  }
  function sumFb() {
    var fb = (d() && d().feedback) || {};
    var ids = Object.keys(fb).filter(function (k) { return fb[k] && !fb[k].del; });
    var done = ids.filter(function (k) { return fb[k].done; });
    if (!ids.length) return '갖고 싶은 기능·불편한 점을 남겨 주세요';
    return '의견 ' + ids.length + '건 · 반영 ' + done.length + '건';
  }
  function sumMind() {
    var ps = (((d() || {}).v9 || {}).psych || {})[(me() || {}).id] || {};
    var done = ['mbti', 'temper', 'role', 'mind', 'talk', 'talent'].filter(function (k) { return ps[k]; }).length;
    return '심리검사 6종 · 내 검사 ' + done + '/6 완료';
  }

  /* ── 행 만들기 ────────────────────────────────────────────── */
  function makeRow(key, ico, title, sum, attrs) {
    var b = DOC_.createElement('button');
    b.type = 'button';
    b.className = 'v25-row';
    b.id = 'v25Row-' + key;
    var a = attrs || {};
    Object.keys(a).forEach(function (k) { b.setAttribute(k, a[k]); });
    b.innerHTML = '<span class="ic">' + ico + '</span>' +
      '<span class="tx"><b>' + esc(title) + '</b><em id="v25S-' + key + '">' + esc(sum) + '</em></span>' +
      '<span class="go">›</span>';
    return b;
  }
  function makeAcc(key, ico, title, sum) {
    var wrap = DOC_.createElement('div');
    wrap.className = 'v25-acc';
    wrap.id = 'v25Acc-' + key;
    var b = DOC_.createElement('button');
    b.type = 'button';
    b.className = 'v25-row';
    b.setAttribute('data-acc', key);
    b.setAttribute('aria-expanded', 'false');
    b.innerHTML = '<span class="ic">' + ico + '</span>' +
      '<span class="tx"><b>' + esc(title) + '</b><em id="v25S-' + key + '">' + esc(sum) + '</em></span>' +
      '<span class="go">▾</span>';
    var body = DOC_.createElement('div');
    body.className = 'v25-acc-body';
    body.id = 'v25Dtl-' + key;
    wrap.appendChild(b);
    wrap.appendChild(body);
    return wrap;
  }
  function setText(id, v) {
    var el = $(id);
    if (el && el.textContent !== v) el.textContent = v;
  }

  /* ── 대시보드 뼈대 ────────────────────────────────────────── */
  var S = {};   /* 요약 함수 묶음 */

  function buildDash() {
    var home = $('view-home');
    if (!home) return;
    var box = $('v25Home');
    if (!box) {
      box = DOC_.createElement('div');
      box.id = 'v25Home';
      box.className = 'v25-dash';

      function section(title) {
        var h = DOC_.createElement('div');
        h.className = 'v25-sec';
        h.innerHTML = '<b>' + esc(title) + '</b>';
        return h;
      }
      function list() { var l = DOC_.createElement('div'); l.className = 'v25-list'; return l; }

      /* ① 오늘 우리 가족 */
      box.appendChild(section('오늘 우리 가족'));
      var l1 = list();
      l1.appendChild(makeRow('loc', '📍', '가족 위치', S.sumLoc, { 'data-go': 'record|place' }));
      l1.appendChild(makeAcc('weather', '☀️', '출근·등교 날씨 · 옷차림', S.sumWeather));
      l1.appendChild(makeAcc('eta', '🏠', '우리 가족 귀가 현황', S.sumEta));
      l1.appendChild(makeRow('chat', '💬', '가족 채팅', S.sumChat, { 'data-go': 'share|chat' }));
      l1.appendChild(makeRow('notice', '📢', '우리 가족 공지', S.sumNotice, { 'data-go': 'share|notices' }));
      box.appendChild(l1);

      /* ② 우리 가족 */
      box.appendChild(section('우리 가족'));
      var fam = DOC_.createElement('div');
      fam.className = 'v25-fam';
      fam.id = 'v25Fam';
      box.appendChild(fam);
      var l2 = list();
      l2.appendChild(makeRow('mind', '💗', '마음 · 테스트', S.sumMind, { 'data-go': 'house|mind' }));
      l2.appendChild(makeRow('fz', '🔮', '오늘의 띠·별자리 운세', '가족 4명 오늘 운세·맞춤 자료 보기', { 'data-act': 'fortune' }));
      box.appendChild(l2);

      /* ③ 일정 · 기록 */
      box.appendChild(section('일정 · 기록'));
      var l3 = list();
      l3.appendChild(makeRow('shift', '🗓️', '아빠 근무표', S.sumShift, { 'data-go': 'sched|shift' }));
      l3.appendChild(makeRow('cal', '📅', '가족 일정', S.sumCal, { 'data-go': 'sched|cal' }));
      l3.appendChild(makeRow('dday', '🎂', '디데이 · 기념일', S.sumDday, { 'data-go': 'sched|dday' }));
      l3.appendChild(makeRow('sb', '🏅', '상벌점 · 다음 달 용돈', S.sumSb, { 'data-go': 'sched|sb' }));
      l3.appendChild(makeRow('money', '💰', '용돈기입장', S.sumMoney, { 'data-go': 'record|money' }));
      l3.appendChild(makeRow('cheer', '🎭', '기분 · 응원 한마디', S.sumCheer, { 'data-go': 'share|cheer' }));
      l3.appendChild(makeRow('praise', '🌟', '저 잘했어요', S.sumPraise, { 'data-go': 'share|praise' }));
      l3.appendChild(makeRow('photos', '📸', '가족 사진', S.sumPhotos, { 'data-go': 'record|album' }));
      box.appendChild(l3);

      /* ④ 소식 · 도구 */
      box.appendChild(section('소식 · 도구'));
      var l4 = list();
      l4.appendChild(makeRow('around', '🧭', '뭐할까? · 주변 장소 찾기', '내 위치 기준 맛집·놀거리·여행지 바로 찾기', { 'data-act': 'around' }));
      l4.appendChild(makeRow('news', '📰', '소식 · 매거진', S.sumNews, { 'data-go': 'house|news' }));
      l4.appendChild(makeRow('fb', '💡', '개선사항 의견', S.sumFb, { 'data-go': 'share|fb' }));
      box.appendChild(l4);

      wire(box);
    }
    /* 히어로 바로 아래 고정 */
    var hero = $('v10Hero');
    if (hero && hero.parentNode === home) {
      if (box.parentNode !== home || box.previousElementSibling !== hero) home.insertBefore(box, hero.nextElementSibling);
    } else if (box.parentNode !== home) {
      home.insertBefore(box, home.firstChild);
    }
    paint();
  }

  /* ── 요약 다시 칠하기 ─────────────────────────────────────── */
  function paint() {
    if (!d() || !me()) return;
    setText('v25S-loc', S.sumLoc());
    setText('v25S-weather', S.sumWeather());
    setText('v25S-eta', S.sumEta());
    setText('v25S-chat', S.sumChat());
    setText('v25S-notice', S.sumNotice());
    setText('v25S-mind', S.sumMind());
    setText('v25S-shift', S.sumShift());
    setText('v25S-cal', S.sumCal());
    setText('v25S-dday', S.sumDday());
    setText('v25S-sb', S.sumSb());
    setText('v25S-money', S.sumMoney());
    setText('v25S-cheer', S.sumCheer());
    setText('v25S-praise', S.sumPraise());
    setText('v25S-photos', S.sumPhotos());
    setText('v25S-news', S.sumNews());
    setText('v25S-fb', S.sumFb());
    paintFam();
  }

  function paintFam() {
    var box = $('v25Fam');
    if (!box) return;
    var ms = members();
    var v9 = ((d() || {}).v9) || {};
    var prof = v9.profiles || {}, psy = v9.psych || {};
    var feed = feedCache || {};
    var guides = feed.memberGuides || [];
    var fzs = (feed.fortunes || {}).zodiacs || {};
    var byRole = {};
    guides.forEach(function (g) { if (g && g.key) byRole[g.key] = g; });

    var html = ms.map(function (m) {
      var p = prof[m.id] || {}, ps = psy[m.id] || {};
      var g = byRole[m.role] || null;
      var zline = (g && g.zodiac) ? ('🐾 ' + g.zodiac + '띠') : '';
      if (g && fzs[g.zodiac] && fzs[g.zodiac].luck) zline += ' · 운세★' + fzs[g.zodiac].luck;
      var mbti = (ps.mbti && ps.mbti.code) ? ps.mbti.code : (p.mbti || '');
      var line = '';
      if (mbti) line = (zline ? zline + ' · ' : '') + '🧩 ' + mbti;
      else if (zline) line = zline + (p.note ? ' · ' + cut(p.note, 10) : '');
      else if (p.note) line = cut(p.note, 16);
      else line = m.birth ? (String(m.birth).slice(5).replace('-', '/') + ' 생일 · 명함 채우기') : '명함 채우기';
      return '<button type="button" class="v25-chip" data-go="house|family" data-anchor="v20ProfileCard">' +
        '<span class="av">' + esc(m.emoji || '🧑') + '</span>' +
        '<span class="nm">' + esc(m.name || '가족') + '<i>' + esc(m.role || '가족') + '</i></span>' +
        '<span class="ln">' + esc(cut(line, 22)) + '</span>' +
        '</button>';
    }).join('');
    if (box.__sig !== html) { box.__sig = html; box.innerHTML = html; }
  }

  /* ── 오늘의 띠·별자리 운세 시트 (V25: 홈 한 줄 → 시트) ── */
  function openFortuneSheet() {
    if (!F || !F.openSheet) return;
    var feed = feedCache || {};
    var fzAll = (feed.fortunes || {});
    var fz = fzAll.zodiacs || {};
    var guides = feed.memberGuides || [];
    var today = fzAll.date || todayYmd();
    var body = members().map(function (m) {
      var g = null;
      guides.forEach(function (x) { if (x && x.key === m.role) g = x; });
      var z = g ? g.zodiac : '';
      var f = z ? fz[z] : null;
      var stars = '';
      if (f && f.luck) stars = '★★★★★'.slice(0, f.luck) + '☆☆☆☆☆'.slice(0, 5 - f.luck);
      var refs = (g && g.refs) || [];
      return '<div class="v25-fz-card">' +
        '<div class="v25-fz-h"><span class="av">' + esc(m.emoji || '🧑') + '</span>' +
        '<b>' + esc(m.name || '가족') + '</b><i>' + esc(m.role || '가족') + '</i>' +
        (z ? '<em>🐾 ' + esc(z) + '띠' + (g && g.sign ? ' · ' + esc(g.sign) : '') + '</em>' : '') + '</div>' +
        (f ? '<div class="v25-fz-luck">오늘 운세 <b>' + stars + '</b>' +
          (f.color ? ' · 행운색 ' + esc(f.color) : '') + (f.num ? ' · 행운수 ' + esc(f.num) : '') + '</div>' +
          '<div class="v25-fz-sum">' + esc(f.summary) + '</div>'
          : '<div class="v25-fz-sum">오늘 운세 자료가 아직 없어요.</div>') +
        (refs.length ? '<details class="v25-fz-ref"><summary>맞춤 자료 ' + refs.length + '개 보기</summary>' +
          refs.map(function (r) { return '<div class="v25-fz-refi"><b>' + esc(r.t) + '</b><span>' + esc(r.m) + '</span></div>'; }).join('') +
          '</details>' : '') +
        '</div>';
    }).join('');
    F.openSheet('<h3>🔮 오늘의 띠·별자리 운세</h3><div class="sdesc">' + esc(today) + ' · 우리 가족</div>' + body +
      '<div class="v25-fz-note">띠는 음력 설날 기준으로 계산해요. 운세는 참고로만 즐겨 주세요 😊</div>');
  }

  /* ── 클릭 연결 ───────────────────────────────────────────── */
  function go(tab, item) {
    try {
      if (global.FAMNAV && global.FAMNAV.go) global.FAMNAV.go(tab, item);
      else if (F && F.view) F.view(tab === 'record' && item === 'place' ? 'map' : tab);
    } catch (e) { }
  }
  function scrollTo(id) {
    var el = $(id);
    if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { el.scrollIntoView(); } }
  }
  function wire(box) {
    box.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var acc = t.closest('[data-acc]');
      if (acc) {
        var key = acc.getAttribute('data-acc');
        var wrap = $('v25Acc-' + key);
        var on = !(wrap && wrap.classList.contains('open'));
        if (wrap) wrap.classList.toggle('open', on);
        acc.setAttribute('aria-expanded', on ? 'true' : 'false');
        acc.querySelector('.go').textContent = on ? '▴' : '▾';
        if (key === 'weather') { var bc = $('briefCard'); if (bc) bc.classList.toggle('open', on); }
        return;
      }
      var act = t.closest('[data-act]');
      if (act) {
        var a = act.getAttribute('data-act');
        if (a === 'around') {
          go('record', 'place');
          setTimeout(function () { scrollTo('v22AroundBanner'); var i = $('v22BnInput'); if (i && i.focus) { try { i.focus({ preventScroll: true }); } catch (x) { } } }, 320);
        } else if (a === 'fortune') {
          openFortuneSheet();
        }
        return;
      }
      var g = t.closest('[data-go]');
      if (g) {
        var parts = String(g.getAttribute('data-go')).split('|');
        go(parts[0], parts[1]);
        var anchor = g.getAttribute('data-anchor');
        if (anchor) setTimeout(function () { scrollTo(anchor); }, 360);
      }
    });
  }

  /* ── 접이식: 브리프·귀가 카드를 상세 영역으로 옮긴다 ────────── */
  function arrangeAcc() {
    var w = $('v25Dtl-weather');
    if (w) {
      var bc = $('briefCard');
      if (bc && bc.parentNode !== w) w.appendChild(bc);
    }
    var e = $('v25Dtl-eta');
    if (e) {
      var ec = $('v10EtaCard');
      if (ec && ec.parentNode !== e) e.appendChild(ec);
      /* 내 귀가 알리기(빠른 버튼)도 같은 접이식 안에 — 시트로 보내면 닫힐 때 버튼이 사라진다 */
      var my = $('v10MyEtaCard');
      if (my && my.parentNode !== e) e.appendChild(my);
    }
  }

  /* ── 위치 통합 허브: 기록 > 📍 위치 한 곳에 모은다 ─────────── */
  function arrangeHub() {
    var map = $('view-map');
    if (!map) return;
    var firstCard = map.querySelector(':scope > .card');
    if (firstCard && !firstCard.id) firstCard.id = 'v25FamMapCard';

    if (!$('v25HubNav')) {
      var nav = DOC_.createElement('div');
      nav.className = 'card v25-hub';
      nav.id = 'v25HubNav';
      nav.innerHTML = '<div class="card-head"><h2>📍 위치 · 여기 한 곳에 모았어요</h2><span class="sub">가족 지도 · 아이들 동선 · 주변 추천</span></div>' +
        '<div class="v25-hub-chips">' +
        '<button type="button" data-scroll="v25FamMapCard">🗺️ 가족 지도</button>' +
        '<button type="button" data-scroll="v21LocCard">🧭 아이들 위치·동선</button>' +
        '<button type="button" data-scroll="v22AroundBanner">🧭 뭐할까?</button>' +
        '<button type="button" data-refresh="1">📍 내 위치 갱신</button>' +
        '</div>' +
        '<div class="hint">가족 위치는 앱을 열어 둔 동안 20~30초마다 갱신되고, 아이들 동선은 30분마다 한 점씩 쌓여요. 위치는 우리 가족만 볼 수 있어요.</div>';
      map.insertBefore(nav, map.firstChild);
      nav.addEventListener('click', function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        var sc = t.closest('[data-scroll]');
        if (sc) { scrollTo(sc.getAttribute('data-scroll')); return; }
        if (t.closest('[data-refresh]')) {
          var b = $('btnShareLoc');
          if (b) b.click();
        }
      });
    }

    var v21 = $('v21LocCard');
    if (v21 && v21.parentNode !== map) map.appendChild(v21);
    var around = $('v22AroundBanner');
    if (around && around.parentNode !== map) map.appendChild(around);
    var loc = $('v10LocCard');
    if (loc) {
      if (loc.parentNode !== map) map.appendChild(loc);
      if (!loc.classList.contains('v25-legacy')) loc.classList.add('v25-legacy');
    }
  }

  /* ── 나머지 카드 자리 옮기기 ───────────────────────────────── */
  function arrangeMoves() {
    /* 오늘의 대표사진 → 사진첩 맨 위 */
    var pod = $('v9PodCard');
    var photos = $('view-photos');
    if (pod && photos) {
      var gridCard = photos.querySelector(':scope > .card');
      if (pod.parentNode !== photos) photos.insertBefore(pod, gridCard || photos.firstChild);
      else if (gridCard && pod.nextElementSibling !== gridCard) photos.insertBefore(pod, gridCard);
    }
    /* 지금 우리 가족 기분 → 소통 > 응원 패널 (명언과 함께)
       · '저 잘했어요'(v17PraiseCard)·'용돈 한눈에'(v17MoneyCard) 는 각 탭에 같은 내용의
         카드가 이미 있어 홈에서는 숨긴다(v25_home.css). 숨겨도 숫자는 계속 갱신되므로
         홈 요약 줄은 그 값을 그대로 읽는다. */
    var mood = $('v9MoodCard');
    var cheer = $('life-cheer');
    if (mood && cheer && mood.parentNode !== cheer) {
      var quote = $('v9QuoteCard');
      if (quote && quote.parentNode === cheer) cheer.insertBefore(mood, quote);
      else cheer.appendChild(mood);
    }
  }

  /* ── 마음·테스트 허브 (우리집 > 💗 마음·테스트) ───────────── */
  var TESTS = [
    { k: 'mbti', e: '🧩', n: 'MBTI 성격유형', s: '12문항' },
    { k: 'temper', e: '🔥', n: '에너지·기질', s: '8문항' },
    { k: 'role', e: '🏡', n: '가족 역할', s: '6문항' },
    { k: 'mind', e: '🌤️', n: '마음 날씨', s: '5문항' },
    { k: 'talk', e: '💬', n: '소통 스타일', s: '6문항' },
    { k: 'talent', e: '🎯', n: '강점·재능', s: '6문항' }
  ];
  function buildMindHub() {
    var pane = $('pane-house-mind');
    if (!pane) return;
    var card = $('v25MindHub');
    if (!card) {
      card = DOC_.createElement('div');
      card.id = 'v25MindHub';
      card.className = 'card v25-mind';
      pane.insertBefore(card, pane.firstChild);
      card.addEventListener('click', function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        var tb = t.closest('[data-v25test]');
        if (tb) {
          var k = tb.getAttribute('data-v25test');
          if (global.FAMPROF && global.FAMPROF.openTest) { global.FAMPROF.openTest(k); return; }
          var alt = DOC_.querySelector('#v20ProfileCard [data-test="' + k + '"]');
          if (alt) alt.click();
          return;
        }
        var qb = t.closest('[data-v25quiz]');
        if (qb) {
          var qi = qb.getAttribute('data-v25quiz');
          quizOpen[qi] = !quizOpen[qi];
          paintMind();
          return;
        }
        var g = t.closest('[data-go]');
        if (g) {
          var parts = String(g.getAttribute('data-go')).split('|');
          go(parts[0], parts[1]);
        }
      });
    }
    paintMind();
  }
  function paintMind() {
    var card = $('v25MindHub');
    if (!card) return;
    var ps = (((d() || {}).v9 || {}).psych || {})[(me() || {}).id] || {};
    var done = TESTS.filter(function (t) { return ps[t.k]; }).length;
    var html = '<div class="card-head"><div><h2>💗 마음 · 테스트</h2>' +
      '<div class="sub">심리검사 6종 · 가족 퀴즈를 한 곳에서 · 내 검사 ' + done + '/6</div></div></div>' +
      '<div class="v25-test-grid">' + TESTS.map(function (t) {
        var on = !!ps[t.k];
        var res = '';
        if (on) {
          if (t.k === 'mbti') res = ps.mbti.code;
          else if (t.k === 'mind') res = (ps.mind.icon || '') + ' ' + ps.mind.score + '점';
          else res = ps[t.k].badge || '완료';
        }
        return '<button type="button" class="v25-test' + (on ? ' done' : '') + '" data-v25test="' + t.k + '">' +
          '<span class="e">' + t.e + '</span>' +
          '<span class="n">' + esc(t.n) + '</span>' +
          '<span class="s">' + (on ? '✓ ' + esc(cut(res, 12)) : t.s) + '</span>' +
          '</button>';
      }).join('') + '</div>';

    /* 가족 퀴즈 (family_feed.json) */
    var feed = feedCache || {};
    var mags = (feed.magazine || []).filter(function (x) { return x && x.quiz && x.quiz.length; });
    if (mags.length) {
      html += '<div class="v25-quiz-h">🧠 가족 퀴즈 · 저녁 식탁에서 같이 풀어보세요</div>';
      mags.forEach(function (x, mi) {
        if (x.m) html += '<div class="v25-quiz-m">' + esc(x.m) + '</div>';
        x.quiz.forEach(function (q, qi) {
          var id = mi + ':' + qi;
          html += '<div class="v25-qi">' +
            '<div class="q">' + esc(q.q) + '</div>' +
            '<button type="button" class="qb" data-v25quiz="' + id + '">' + (quizOpen[id] ? '🙈 정답 가리기' : '💡 정답 보기') + '</button>' +
            (quizOpen[id] ? '<div class="a">' + esc(q.a) + '</div>' : '') +
            '</div>';
        });
      });
    }
    html += '<div class="v25-mind-links">' +
      '<button type="button" data-go="house|family">🪪 명함에서 내 결과 보기</button>' +
      '<button type="button" data-go="house|news">📰 매거진 속 상식·퀴즈</button>' +
      '</div>';
    if (card.__sig !== html) { card.__sig = html; card.innerHTML = html; }
  }

  /* ── 실행 ────────────────────────────────────────────────── */
  function arrange() {
    if (!F || !F.doc() || !F.me()) return;
    try { buildDash(); } catch (e) { if (global.console) console.warn('v25 dash', e); }
    try { arrangeAcc(); } catch (e) { }
    try { arrangeHub(); } catch (e) { }
    try { arrangeMoves(); } catch (e) { }
    try { buildMindHub(); } catch (e) { }
  }

  function setup() {
    if (!global.FAM || !global.FAM.doc || !global.FAM.doc() || !global.FAM.me || !global.FAM.me()) return false;
    F = global.FAM;
    if (!booted) { booted = true; ON = true; }
    S.sumLoc = sumLoc; S.sumWeather = sumWeather; S.sumEta = sumEta; S.sumChat = sumChat;
    S.sumNotice = sumNotice; S.sumMind = sumMind; S.sumCal = sumCal; S.sumDday = sumDday;
    S.sumSb = sumSb; S.sumMoney = sumMoney; S.sumCheer = sumCheer; S.sumPraise = sumPraise;
    S.sumShift = sumShift;
    S.sumPhotos = sumPhotos; S.sumNews = sumNews; S.sumFb = sumFb;
    arrange();
    return true;
  }

  /* 피드(가족 퀴즈·띠) 는 로그인 뒤 한 번만 — 로드 후 타이머 종료 */
  var _v25FeedT = setInterval(function () {
    if (!ON) return;
    if (feedCache) { clearInterval(_v25FeedT); return; }
    loadFeed(function () { try { paint(); paintMind(); } catch (e) { } });
  }, 2000);

  var _v25SetupT = setInterval(function () {
    try {
      if (ON) { clearInterval(_v25SetupT); return; }
      if (!global.FAM || !global.FAM.doc || !global.FAM.doc() || !global.FAM.me || !global.FAM.me()) return;
      setup();
    } catch (e) { }
  }, 1200);

  /* 20초마다 요약 숫자·자리만 맞춘다(렌더·동기화 시에도 즉시 갱신됨) */
  setInterval(function () {
    if (!ON || DOC_.hidden) return;
    try { arrange(); } catch (e) { }
  }, 20000);

  /* 자정이 지나면 '오늘' 표기가 새 날짜로 */
  setInterval(function () {
    if (!ON) return;
    var y = todayYmd();
    if (y !== lastYmd) { lastYmd = y; try { paint(); } catch (e) { } }
  }, 60000);

  var prevRender = global.__FAM_RENDER;
  global.__FAM_RENDER = function () {
    if (prevRender) { try { prevRender(); } catch (e) { } }
    try { if (ON) { arrange(); } } catch (e) { }
  };
  var prevView = global.__FAM_VIEW;
  global.__FAM_VIEW = function (v) {
    if (prevView) { try { prevView(v); } catch (e) { } }
    try { if (ON) { arrange(); if (v === 'map') setTimeout(function () { scrollTo('v25HubNav'); }, 120); } } catch (e) { }
  };

  global.FAMV25 = {
    refresh: function () { try { arrange(); } catch (e) { } },
    hub: function () { go('record', 'place'); },
    tests: function () { return TESTS.slice(); }
  };
})(window);
