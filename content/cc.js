/* ============================================================================
   상국포털 · 3채널 콘텐츠 캘린더 (유튜브 · 블로그 · 인스타) — V123
   - 상단 ← 상국포털 뒤로가기: 같은 출처(상국포털)에서 왔으면 history.back(),
     아니면 ../../ (홈)으로 이동
   - 채널별 카테고리 필터 칩(상단 + 날짜 상세 모달 양쪽):
       블로그   : 전체 / 네이버 / 티스토리 + 세부 블로그(소통의 공간 등)
       유튜브   : 전체 + 5개 채널(미쁠·미쁠세라·세라·자격증 합격노트·심쿵짤)
       인스타   : 계정(@feelyour2026 등) + 유형(릴스·게시물)
     필터를 바꾸면 달력 칸 건수·히트맵 강도·월 총건수·모달 목록이 즉시 재계산된다
   - 날짜 칸: 작은 날짜 숫자 + 작은 발행 건수 배지(겹치지 않음)
   - YouTube · Instagram: 그날 첫 업로드의 썸네일을 칸 안에 표시,
     오른쪽 위 [썸네일] 토글 → localStorage + window.PortalContentBridge.setThumbEnabled()
     (블로그는 썸네일 버튼 자체가 없음)
   - 날짜 칸 탭 → 그날 항목 목록 모달
     · 블로그: 플랫폼 배지(네이버 / 티스토리) + 블로그 이름 배지 + 시각
     · 유튜브: 채널명 배지 + 유형 배지(쇼츠 / 영상) + 썸네일 + 제목 + 업로드 시각
     · 인스타: 계정 배지 + 유형 배지(릴스 / 게시물) + 시각
   ========================================================================== */
(function () {
  'use strict';

  var CHANNEL = (document.body && document.body.getAttribute('data-channel')) || 'youtube';
  var CH = {
    youtube:   { label: '유튜브', logo: '/content/logos/youtube.png', others: ['blog', 'instagram'], hasThumb: true },
    blog:      { label: '블로그', logo: '/content/logos/blog.png',    others: ['youtube', 'instagram'], hasThumb: false },
    instagram: { label: '인스타', logo: '/content/logos/instagram.png', others: ['youtube', 'blog'], hasThumb: true }
  };
  var cur = CH[CHANNEL] || CH.youtube;
  var WD = ['일', '월', '화', '수', '목', '금', '토'];

  var app = document.getElementById('ccApp');
  var modal = document.getElementById('ccModal');
  var DATA = null;
  var view = { y: 0, m: 0 };
  var thumbOn = true;
  var loading = false;
  var modalDate = null;

  /* 활성 필터 — 키: platform · source · account · kind (기본 'all') */
  var F = { platform: 'all', source: 'all', account: 'all', kind: 'all' };

  /* ── 유틸 ───────────────────────────────────────────────────────────── */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(y, m, d) { return y + '-' + pad2(m) + '-' + pad2(d); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function hexRgb(h) {
    h = (h || '').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (isNaN(n)) return [212, 175, 55];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(rgb, a) { return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + a + ')'; }
  function heatLevel(c) { return c >= 8 ? 4 : c >= 5 ? 3 : c >= 2 ? 2 : c ? 1 : 0; }
  function heatBg(count) {
    var ch = (DATA && DATA.channels && DATA.channels[CHANNEL]) || {};
    var a1 = hexRgb(ch.accent || '#D4AF37');
    var a2 = hexRgb(ch.accent2 || '#F0DA9B');
    var lv = heatLevel(count);
    if (!lv) return null;
    return 'linear-gradient(158deg,' + rgba(a1, 0.16 + lv * 0.13) + ' 0%,' + rgba(a2, 0.08 + lv * 0.09) + ' 100%)';
  }

  /* ── 썸네일 토글 상태 (localStorage + Android 다리) ───────────────────── */
  var THUMB_KEY = 'sg_cc_thumb_' + CHANNEL;
  function loadThumbPref() {
    if (!cur.hasThumb) return false;
    try {
      var v = localStorage.getItem(THUMB_KEY);
      if (v === '0') return false;
      if (v === '1') return true;
    } catch (e) {}
    try {
      if (window.PortalContentBridge && typeof window.PortalContentBridge.isThumbEnabled === 'function') {
        return !!window.PortalContentBridge.isThumbEnabled(CHANNEL);
      }
    } catch (e) {}
    return true;
  }
  function saveThumbPref(on) {
    try { localStorage.setItem(THUMB_KEY, on ? '1' : '0'); } catch (e) {}
    try {
      if (window.PortalContentBridge && typeof window.PortalContentBridge.setThumbEnabled === 'function') {
        window.PortalContentBridge.setThumbEnabled(CHANNEL, !!on);
      }
    } catch (e) {}
  }

  /* ── 데이터 ─────────────────────────────────────────────────────────── */
  function fetchData(force) {
    var url = '../data.json' + (force ? ('?t=' + Date.now()) : '');
    return fetch(url, { cache: force ? 'no-store' : 'default' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  function channelData() {
    return (DATA && DATA.channels && DATA.channels[CHANNEL]) || { items: [], sources: [], month_counts: {} };
  }
  function allItems() { return channelData().items || []; }

  /* ── 필터 ───────────────────────────────────────────────────────────── */
  function platformOfSource(name) {
    var srcs = channelData().sources || [];
    for (var i = 0; i < srcs.length; i++) if (srcs[i] && srcs[i].name === name) return srcs[i].platform || '';
    var its = allItems();
    for (var j = 0; j < its.length; j++) if (its[j] && its[j].source === name && its[j].platform) return its[j].platform;
    return '';
  }
  function matchFilters(it) {
    if (!it) return false;
    if (CHANNEL === 'blog') {
      if (F.platform !== 'all' && (it.platform || '') !== F.platform) return false;
      if (F.source !== 'all' && (it.source || '') !== F.source) return false;
      return true;
    }
    if (CHANNEL === 'youtube') {
      if (F.source !== 'all' && (it.source || '') !== F.source) return false;
      return true;
    }
    if (F.account !== 'all' && (it.account || '') !== F.account) return false;
    if (F.kind !== 'all' && (it.kind || '') !== F.kind) return false;
    return true;
  }
  function filteredItems() { return allItems().filter(matchFilters); }

  function monthArr(y, m) {
    var pre = y + '-' + pad2(m) + '-';
    return allItems().filter(function (it) { return it && it.date && it.date.indexOf(pre) === 0; });
  }
  function itemsOfMonth(y, m) {
    var pre = y + '-' + pad2(m) + '-';
    var out = {};
    filteredItems().forEach(function (it) {
      if (!it || !it.date || it.date.indexOf(pre) !== 0) return;
      var d = parseInt(it.date.slice(8, 10), 10);
      (out[d] = out[d] || []).push(it);
    });
    return out;
  }
  function totalOfMonth(y, m) {
    var pre = y + '-' + pad2(m) + '-';
    return filteredItems().filter(function (it) { return it && it.date && it.date.indexOf(pre) === 0; }).length;
  }

  function ytShort(it) { return it && (it.kind === 'short' || /\/shorts\//i.test(it.url || '')); }
  function igKindLabel(k) { return k === 'reel' ? '릴스' : k === 'post' ? '게시물' : (k || '게시물'); }

  function filterGroups() {
    var ma = monthArr(view.y, view.m);
    var groups = [];
    if (CHANNEL === 'youtube') {
      var names = [];
      (channelData().sources || []).forEach(function (s) { if (s && s.name && names.indexOf(s.name) < 0) names.push(s.name); });
      ma.forEach(function (it) { if (it.source && names.indexOf(it.source) < 0) names.push(it.source); });
      var yChips = [{ v: 'all', label: '전체', n: ma.length, on: F.source === 'all' }];
      names.forEach(function (n) {
        yChips.push({ v: n, label: n, n: ma.filter(function (it) { return it.source === n; }).length, on: F.source === n });
      });
      groups.push({ key: 'source', label: '채널', chips: yChips });
      return groups;
    }
    if (CHANNEL === 'blog') {
      var plats = [];
      (channelData().sources || []).forEach(function (s) { if (s && s.platform && plats.indexOf(s.platform) < 0) plats.push(s.platform); });
      ma.forEach(function (it) { if (it.platform && plats.indexOf(it.platform) < 0) plats.push(it.platform); });
      /* 표시 순서: 네이버 → 티스토리 (그 밖의 값은 뒤에) */
      var PREF = ['네이버', '티스토리'];
      plats.sort(function (a, b) { var ia = PREF.indexOf(a), ib = PREF.indexOf(b); if (ia < 0) ia = 99; if (ib < 0) ib = 99; return ia - ib; });
      var pChips = [{ v: 'all', label: '전체', n: ma.length, on: F.platform === 'all' }];
      plats.forEach(function (p) {
        pChips.push({ v: p, label: p, n: ma.filter(function (it) { return it.platform === p; }).length, on: F.platform === p });
      });
      groups.push({ key: 'platform', label: '플랫폼', chips: pChips });

      var inPlat = ma.filter(function (it) { return F.platform === 'all' || it.platform === F.platform; });
      var namesB = [];
      (channelData().sources || []).forEach(function (s) {
        if (!s || !s.name) return;
        if (F.platform !== 'all' && s.platform !== F.platform) return;
        if (namesB.indexOf(s.name) < 0) namesB.push(s.name);
      });
      ma.forEach(function (it) {
        if (!it.source) return;
        if (F.platform !== 'all' && it.platform !== F.platform) return;
        if (namesB.indexOf(it.source) < 0) namesB.push(it.source);
      });
      var sChips = [{ v: 'all', label: '전체', n: inPlat.length, on: F.source === 'all' }];
      namesB.forEach(function (n) {
        sChips.push({ v: n, label: n, n: inPlat.filter(function (it) { return it.source === n; }).length, on: F.source === n });
      });
      groups.push({ key: 'source', label: '블로그', chips: sChips });
      return groups;
    }
    /* instagram */
    var accs = [];
    ma.forEach(function (it) { if (it.account && accs.indexOf(it.account) < 0) accs.push(it.account); });
    var aChips = [{ v: 'all', label: '전체', n: ma.length, on: F.account === 'all' }];
    accs.forEach(function (a) {
      aChips.push({ v: a, label: a, n: ma.filter(function (it) { return it.account === a; }).length, on: F.account === a });
    });
    groups.push({ key: 'account', label: '계정', chips: aChips });
    var kinds = [];
    ma.forEach(function (it) { if (it.kind && kinds.indexOf(it.kind) < 0) kinds.push(it.kind); });
    if (!kinds.length) kinds.push('reel');
    var kChips = [{ v: 'all', label: '전체', n: ma.length, on: F.kind === 'all' }];
    kinds.forEach(function (k) {
      kChips.push({ v: k, label: igKindLabel(k), n: ma.filter(function (it) { return it.kind === k; }).length, on: F.kind === k });
    });
    groups.push({ key: 'kind', label: '유형', chips: kChips });
    return groups;
  }

  function setFilter(key, val) {
    if (CHANNEL === 'blog' && key === 'platform') {
      if (val === 'all' || F.platform === val) { F.platform = 'all'; F.source = 'all'; }
      else {
        F.platform = val;
        if (F.source !== 'all' && platformOfSource(F.source) !== val) F.source = 'all';
      }
    } else if (CHANNEL === 'blog' && key === 'source') {
      if (val === 'all' || F.source === val) F.source = 'all';
      else { F.source = val; var pp = platformOfSource(val); if (pp) F.platform = pp; }
    } else {
      if (val === 'all' || F[key] === val) F[key] = 'all';
      else F[key] = val;
    }
    draw();
    if (modal && modalDate && modal.classList.contains('open')) renderModal();
  }

  function firstOfDay(arr) {
    var timed = arr.filter(function (x) { return x.time; }).sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; });
    if (timed.length) return timed[0];
    /* 시간이 없으면 데이터(최신순)의 마지막 = 그날 가장 먼저 올라온 항목 */
    return arr[arr.length - 1];
  }

  function todayStr() {
    var n = new Date();
    /* KST 기준 오늘 (브라우저 시간대와 무관하게 한국 시간) */
    var k = new Date(n.getTime() + (n.getTimezoneOffset() + 540) * 60000);
    return ymd(k.getFullYear(), k.getMonth() + 1, k.getDate());
  }

  /* ── 렌더: 상단 뒤로가기 + 머리말 ──────────────────────────────────────── */
  function backHtml() {
    return '<div class="cc-topbar">' +
      '<button type="button" class="cc-back" id="ccBack" aria-label="뒤로가기">← 뒤로</button>' +
      '<span class="cc-cur">' + esc(cur.label) + ' 캘린더</span>' +
    '</div>';
  }

  function headerHtml() {
    var thumbBtn = '';
    if (cur.hasThumb) {
      thumbBtn = '<button type="button" class="cc-thumb-btn' + (thumbOn ? ' on' : '') + '" id="ccThumbBtn" aria-pressed="' + (thumbOn ? 'true' : 'false') + '" title="날짜 칸 썸네일 켜기/끄기">' +
        '<span class="dot"></span>썸네일 ' + (thumbOn ? 'ON' : 'OFF') + '</button>';
    }
    return '<header class="cc-head">' +
      '<div class="cc-head-l">' +
        '<img class="cc-logo" src="' + cur.logo + '" alt="' + esc(cur.label) + '">' +
        '<div class="cc-mnav" aria-label="월 이동">' +
          '<button type="button" class="cc-arrow" data-nav="-1" aria-label="이전 달">＜</button>' +
          '<span class="cc-title" id="ccTitle"><b>' + view.m + '월</b> <span class="cc-total">' + totalOfMonth(view.y, view.m) + '건</span></span>' +
          '<button type="button" class="cc-arrow" data-nav="1" aria-label="다음 달">＞</button>' +
        '</div>' +
      '</div>' +
      '<div class="cc-head-r">' +
        '<button type="button" class="cc-refresh" id="ccRefresh" aria-label="새로고침" title="지금 새로고침">↻</button>' +
        thumbBtn +
      '</div>' +
    '</header>';
  }

  /* ── 렌더: 카테고리 필터 칩 ──────────────────────────────────────────── */
  function filtersHtml() {
    var gs = filterGroups();
    if (!gs.length) return '';
    var h = '<div class="cc-filters" aria-label="카테고리 필터">';
    gs.forEach(function (g) {
      h += '<div class="cc-frow"><span class="cc-flab">' + esc(g.label) + '</span>' +
        '<div class="cc-fchips" role="group" aria-label="' + esc(g.label) + ' 필터">';
      g.chips.forEach(function (c) {
        h += '<button type="button" class="cc-fchip' + (c.on ? ' on' : '') + (c.n === 0 ? ' zero' : '') + '"' +
          ' data-fk="' + esc(g.key) + '" data-fv="' + esc(c.v) + '" aria-pressed="' + (c.on ? 'true' : 'false') + '">' +
          '<span>' + esc(c.label) + '</span><i>' + c.n + '</i></button>';
      });
      h += '</div></div>';
    });
    h += '</div>';
    return h;
  }

  function bindFilterBox(root) {
    if (!root) return;
    var chips = root.querySelectorAll('.cc-fchip[data-fk]');
    Array.prototype.forEach.call(chips, function (b) {
      b.addEventListener('click', function () {
        setFilter(b.getAttribute('data-fk'), b.getAttribute('data-fv'));
      });
    });
  }

  function weekdaysHtml() {
    return '<div class="cc-weekdays" aria-hidden="true">' + WD.map(function (w) { return '<span>' + w + '</span>'; }).join('') + '</div>';
  }

  /* ── 렌더: 달력 칸 ───────────────────────────────────────────────────── */
  function gridHtml() {
    var y = view.y, m = view.m;
    var first = new Date(y, m - 1, 1).getDay();
    var days = new Date(y, m, 0).getDate();
    var byDay = itemsOfMonth(y, m);
    var today = todayStr();
    var showThumb = cur.hasThumb && thumbOn;
    var html = '';

    for (var b = 0; b < first; b++) html += '<button type="button" class="cc-cell blank" tabindex="-1" aria-hidden="true"></button>';

    for (var d = 1; d <= days; d++) {
      var ds = ymd(y, m, d);
      var arr = byDay[d] || [];
      var cnt = arr.length;
      var lv = heatLevel(cnt);
      var cls = 'cc-cell heat-' + lv + (ds === today ? ' today' : '');
      var style = '';
      var bg = heatBg(cnt);
      if (bg) style = ' style="background:' + bg + ';"';

      var thumbHtml = '';
      if (showThumb && cnt) {
        var firstItem = firstOfDay(arr);
        if (firstItem && firstItem.thumb) {
          cls += ' has-thumb';
          thumbHtml = '<i class="cc-thumb" style="background-image:url(\'' + esc(firstItem.thumb).replace(/'/g, '%27') + '\');"></i>';
        }
      }
      var aria = m + '월 ' + d + '일 ' + WD[new Date(y, m - 1, d).getDay()] + '요일' + (cnt ? (', ' + cnt + '건') : ', 발행 없음');
      html += '<button type="button" class="' + cls + '"' + style + ' data-date="' + ds + '" aria-label="' + esc(aria) + '">' +
        thumbHtml +
        '<span class="cc-day">' + d + '</span>' +
        (cnt ? '<span class="cc-cnt">' + cnt + '</span>' : '') +
      '</button>';
    }

    var cells = first + days;
    var tail = (7 - (cells % 7)) % 7;
    for (var t = 0; t < tail; t++) html += '<button type="button" class="cc-cell blank" tabindex="-1" aria-hidden="true"></button>';
    return '<div class="cc-grid" id="ccGrid" role="grid" aria-label="' + esc(cur.label) + ' ' + m + '월 콘텐츠 달력">' + html + '</div>';
  }

  /* ── 렌더: 아래 이동 로고 버튼 + 출처 안내 ───────────────────────────── */
  function footHtml() {
    var html = '<footer class="cc-foot" aria-label="다른 채널 캘린더로 이동">';
    cur.others.forEach(function (k) {
      var o = CH[k];
      html += '<a class="cc-jump" href="../' + k + '/" aria-label="' + esc(o.label) + ' 콘텐츠 캘린더로 이동">' +
        '<img src="' + o.logo + '" alt="' + esc(o.label) + '">' +
        '<span class="tx"><b>' + esc(o.label) + ' 캘린더</b><small>다른 공간으로 이동</small></span>' +
        '<span class="go">→</span></a>';
    });
    html += '</footer>';
    return html;
  }

  function metaHtml() {
    var meta = (DATA && DATA.meta && DATA.meta[CHANNEL]) || {};
    var cd = channelData();
    var srcs = cd.sources || [];
    var stBits = [];
    if (CHANNEL === 'blog') {
      var ok = srcs.filter(function (s) { return s.status === 'ok'; }).length;
      stBits.push('RSS ' + ok + '/' + srcs.length + '곳 정상 · 총 ' + (cd.total || 0) + '건');
    } else if (CHANNEL === 'youtube') {
      var yok = srcs.filter(function (s) { return s.status === 'ok'; }).length;
      stBits.push('채널 ' + yok + '/' + srcs.length + '개 정상 · 총 ' + (cd.total || 0) + '건');
    } else {
      stBits.push('로컬 기록 ' + (cd.total || 0) + '건 · 게시물 재현/생성 없음');
    }
    return '<div class="cc-meta">' +
      '<b>출처 · ' + esc(meta.label || '') + '</b> — ' + esc(meta.note || '') +
      '<span class="st">' + esc(stBits.join(' · ')) + ' · 기준 ' + esc((DATA.generated_at || '').replace('T', ' ').slice(0, 16)) + ' (KST)</span>' +
    '</div>';
  }

  function draw() {
    if (!DATA) return;
    var scrollMap = {};
    var oldChips = app.querySelectorAll('.cc-fchips[aria-label]');
    Array.prototype.forEach.call(oldChips, function (el) {
      scrollMap[el.getAttribute('aria-label')] = el.scrollLeft;
    });
    app.innerHTML = backHtml() + headerHtml() + filtersHtml() + weekdaysHtml() + gridHtml() + footHtml() + metaHtml();
    var newChips = app.querySelectorAll('.cc-fchips[aria-label]');
    Array.prototype.forEach.call(newChips, function (el) {
      var key = el.getAttribute('aria-label');
      if (scrollMap.hasOwnProperty(key)) el.scrollLeft = scrollMap[key];
    });
    bind();
  }

  /* ── 뒤로가기 ───────────────────────────────────────────────────────── */
  function goBack() {
    if (window.history.length > 1) {
      try { window.history.back(); return; } catch (e) {}
    }
    location.href = '../../';
  }

  function bind() {
    var bk = document.getElementById('ccBack');
    if (bk) bk.addEventListener('click', goBack);
    bindFilterBox(app);
    var navBtns = app.querySelectorAll('[data-nav]');
    Array.prototype.forEach.call(navBtns, function (b) {
      b.addEventListener('click', function () {
        var delta = parseInt(b.getAttribute('data-nav'), 10);
        var nd = new Date(view.y, view.m - 1 + delta, 1);
        view.y = nd.getFullYear(); view.m = nd.getMonth() + 1;
        draw();
      });
    });
    var grid = document.getElementById('ccGrid');
    if (grid) {
      grid.addEventListener('click', function (ev) {
        var cell = ev.target.closest ? ev.target.closest('.cc-cell[data-date]') : null;
        if (!cell) return;
        openDay(cell.getAttribute('data-date'));
      });
    }
    var tb = document.getElementById('ccThumbBtn');
    if (tb) {
      tb.addEventListener('click', function () {
        thumbOn = !thumbOn;
        saveThumbPref(thumbOn);
        draw();
      });
    }
    var rb = document.getElementById('ccRefresh');
    if (rb) {
      rb.addEventListener('click', function () {
        if (loading) return;
        loading = true;
        rb.classList.add('spin');
        fetchData(true).then(function (d) {
          DATA = d;
          loading = false;
          draw();
          if (modal && modalDate && modal.classList.contains('open')) renderModal();
        }).catch(function () {
          loading = false;
          draw();
        });
      });
    }
  }

  /* ── 날짜 상세 모달 ───────────────────────────────────────────────────── */
  function itemBadges(it) {
    var b = [];
    if (CHANNEL === 'blog') {
      var pf = it.platform || '';
      if (pf === '네이버') b.push('<span class="cc-badge plat naver">네이버</span>');
      else if (pf === '티스토리') b.push('<span class="cc-badge plat tistory">티스토리</span>');
      else if (pf) b.push('<span class="cc-badge plat">' + esc(pf) + '</span>');
      if (it.source) b.push('<span class="cc-badge src">' + esc(it.source) + '</span>');
      if (it.time) b.push('<span class="cc-aux">' + esc(it.time) + '</span>');
    } else if (CHANNEL === 'youtube') {
      if (it.source) b.push('<span class="cc-badge yt">' + esc(it.source) + '</span>');
      if (ytShort(it)) b.push('<span class="cc-badge kind short">쇼츠</span>');
      else b.push('<span class="cc-badge kind video">영상</span>');
      if (it.time) b.push('<span class="cc-aux">' + esc(it.time) + '</span>');
    } else {
      if (it.account) b.push('<span class="cc-badge ig">' + esc(it.account) + '</span>');
      b.push('<span class="cc-badge kind' + (it.kind === 'reel' ? ' reel' : '') + '">' + esc(igKindLabel(it.kind)) + '</span>');
      if (it.time) b.push('<span class="cc-aux">' + esc(it.time) + '</span>');
      if (it.origin === 'local_records') b.push('<span class="cc-aux">로컬 발행 기록</span>');
    }
    return b.join('');
  }

  function itemHtml(it) {
    var th = (CHANNEL === 'youtube' || CHANNEL === 'instagram') && it.thumb
      ? '<span class="cc-ith"><img src="' + esc(it.thumb) + '" alt="" loading="lazy"></span>' : '';
    return '<a class="cc-item' + (th ? ' has-thumb' : '') + '" href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer">' +
      th +
      '<span class="cc-ibody">' +
        '<span class="t">' + esc(it.title) + '</span>' +
        '<span class="m">' + itemBadges(it) + '<span class="lk">열기 →</span></span>' +
      '</span>' +
    '</a>';
  }

  function sortByTime(arr) {
    return arr.slice().sort(function (a, b) {
      if (a.time && b.time) return a.time < b.time ? -1 : a.time > b.time ? 1 : 0;
      if (a.time) return -1;
      if (b.time) return 1;
      return (b.n || 0) - (a.n || 0);
    });
  }

  function renderModal() {
    if (!modal || !modalDate) return;
    var ds = modalDate;
    var arr = sortByTime(filteredItems().filter(function (it) { return it && it.date === ds; }));
    var parts = ds.split('-');
    var y = parseInt(parts[0], 10), m = parseInt(parts[1], 10), d = parseInt(parts[2], 10);
    var wd = WD[new Date(y, m - 1, d).getDay()];
    var itemsHtml = arr.length ? arr.map(itemHtml).join('') : '<div class="cc-empty">이 날은 선택한 조건의 발행 기록이 없습니다.</div>';

    modal.innerHTML =
      '<div class="cc-sheet" role="document">' +
        '<div class="cc-sheet-h">' +
          '<div><b>' + m + '월 ' + d + '일 (' + wd + ')</b><small>' + arr.length + '건</small></div>' +
          '<button type="button" class="cc-close" id="ccClose" aria-label="닫기">✕ 닫기</button>' +
        '</div>' +
        filtersHtml() +
        '<div class="cc-list">' + itemsHtml + '</div>' +
      '</div>';
    bindFilterBox(modal);
    var closeBtn = document.getElementById('ccClose');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
  }

  function openDay(ds) {
    modalDate = ds;
    renderModal();
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }
  function closeModal() {
    modalDate = null;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }
  if (modal) {
    modal.addEventListener('click', function (ev) { if (ev.target === modal) closeModal(); });
  }
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') closeModal(); });

  /* ── 시작 ────────────────────────────────────────────────────────────── */
  function boot() {
    thumbOn = loadThumbPref();
    app.innerHTML = '<div class="cc-skel" aria-label="불러오는 중"></div>';
    fetchData(false).then(function (d) {
      DATA = d;
      var mm = (d.month || d.generated_date || '').split('-');
      if (mm.length >= 2) { view.y = parseInt(mm[0], 10); view.m = parseInt(mm[1], 10); }
      else { var n = new Date(); view.y = n.getFullYear(); view.m = n.getMonth() + 1; }
      draw();
    }).catch(function () {
      app.innerHTML = '<div class="cc-err">콘텐츠 달력을 불러오지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.' +
        '<br><button type="button" id="ccRetry">다시 시도</button></div>';
      var r = document.getElementById('ccRetry');
      if (r) r.addEventListener('click', boot);
    });
  }
  boot();
})();
