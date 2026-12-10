/* ============================================================================
   우리가족포털 V23 · 상벌점 → 다음 달 용돈  (v23_sb.js)   2026-12-10
   ----------------------------------------------------------------------------
   · DOC.v23sb
       baseAllowance : { tla123439: number, jiyulsim: number }  (부모 설정 월 기본 용돈, 미설정 0)
       items         : { [id]: { id, kind:'plus'|'minus', title, pts, order, del, at } }
       counts        : { 'YYYY-MM': { [kidId]: { [itemId]: 누적 횟수 } } }
       at            : { 'YYYY-MM': { [kidId]: 마지막조정시각 } }  ← 기기 간 병합 기준
   · 1점 = 1,000원 변동. '이번 달 점수'가 '다음 달 용돈'의 기준이 된다.
   · 지섭(tla123439)·지율(jiyulsim)만 대상 — 중복 계정(감자지율 등)은 제외.
   · 부모 계정은 아이디(simsangguk·20713387)와 역할(아빠·엄마)을 '둘 다' 확인한다.
     화면(입력·버튼 숨김)과 저장 함수(bump·setBase·추가·수정·삭제) 양쪽에서 잠근다(이중 잠금).
   · 아이는 모든 변경 버튼·입력창 없이 조회 전용 — 우리 가족 전체 항목과 지섭·지율 점수·
     다음 달 예상 용돈을 함께 본다.
   · 바꿀 때마다 localStorage(sgf9_v23sb_snap_v1)에 최근 스냅샷 20개를 남긴다.
     삭제는 항목을 지우지 않고 del:1 만 남겨 지난 달 기록·복구가 가능하다.
   · 카드 3곳
       #v23SbBoardCard : 일정 > 🏅 상벌점 패널(pane-sched-sb) 최상단
       #v23SbHomeCard  : 홈 배너(미쁠 안내 포함)
       #v23SbMoneyNote : 기록 > 💰 용돈기입장 상단
   ========================================================================== */
(function (global) {
  'use strict';

  var DOC_ = document;
  var F = null, ON = false;
  var WON_PER_PT = 1000;          /* 1점 = 1,000원 */

  /* 대상 아이 — 아이디 고정, 계정이 없으면 이름으로 찾는다(중복 계정 제외) */
  var KIDS = [
    { id: 'tla123439', nm: '지섭', emoji: '👦' },
    { id: 'jiyulsim', nm: '지율', emoji: '👦' }
  ];
  var KID_IDS = [KIDS[0].id, KIDS[1].id];

  /* 부모 전용 계정 — 이 아이디이면서 역할이 아빠·엄마일 때만 수정할 수 있다 */
  var PARENT_IDS = { 'simsangguk': 1, '20713387': 1 };

  var selKid = KIDS[0].id;
  var selMonth = '';              /* 'YYYY-MM' — 비어 있으면 이번 달 */

  function $(id) { return DOC_.getElementById(id); }
  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function num(n) { var v = Number(n); return isFinite(v) ? v : 0; }
  function com(n) { return num(n).toLocaleString('ko-KR'); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function nowMs() { return Date.now(); }

  function monthOf(ts) { var d = new Date(ts); return d.getFullYear() + '-' + pad2(d.getMonth() + 1); }
  function thisMonth() { return monthOf(nowMs()); }
  function shiftMonth(m, d) {
    var p = String(m).split('-');
    var y = Number(p[0]), mo = Number(p[1]) - 1 + d;
    var dt = new Date(y, mo, 1);
    return dt.getFullYear() + '-' + pad2(dt.getMonth() + 1);
  }
  function monthKo(m) {
    var p = String(m).split('-');
    if (p.length !== 2) return m;
    return Number(p[1]) + '월';
  }
  function monthFullKo(m) {
    var p = String(m).split('-');
    if (p.length !== 2) return m;
    return Number(p[0]) + '년 ' + Number(p[1]) + '월';
  }

  /* ---------------- 데이터 ---------------- */
  function d() { return (F && F.doc) ? F.doc() : null; }
  function save(reason) { try { if (F && F.save) F.save(); } catch (e) {} snap(reason); }

  /* ---------------- 백업: 이 기기(localStorage) 자동 스냅샷 ---------------- */
  var SNAP_KEY = 'sgf9_v23sb_snap_v1';
  var SNAP_MAX = 20;
  function snapList() {
    try {
      var a = JSON.parse(global.localStorage.getItem(SNAP_KEY) || '[]');
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }
  function lastSnap() { var a = snapList(); return a.length ? a[a.length - 1] : null; }
  function snap(reason) {
    try {
      var s = node(); if (!s) return null;
      var arr = snapList();
      var json = JSON.stringify(s);
      var last = arr.length ? arr[arr.length - 1] : null;
      if (last && last.json === json) return last;      /* 바뀐 게 없으면 새로 쌓지 않는다 */
      var rec = { at: nowMs(), by: (me() || {}).id || '', why: reason || '', json: json };
      arr.push(rec);
      while (arr.length > SNAP_MAX) arr.shift();
      global.localStorage.setItem(SNAP_KEY, JSON.stringify(arr));
      return rec;
    } catch (e) { return null; }
  }
  /* 기기 백업에서 빠진 항목만 되살린다(누적 횟수·기본 용돈은 지금 값을 그대로 둔다) */
  function restoreSnap() {
    if (!isParent()) { toast('기기 백업 복원은 엄마·아빠만 할 수 있어요'); return; }
    var last = lastSnap();
    if (!last) { toast('복원할 기기 백업이 없어요'); return; }
    var old = null;
    try { old = JSON.parse(last.json); } catch (e) { old = null; }
    if (!old || !old.items) { toast('백업을 읽지 못했어요'); return; }
    var s = node(); if (!s) return;
    var n = 0;
    Object.keys(old.items).forEach(function (id) {
      var a = old.items[id];
      if (a && !s.items[id]) { s.items[id] = a; n++; }
    });
    if (!n) { toast('빠진 항목이 없어요 — 지금 화면이 최신이에요'); return; }
    save('restore');
    render();
    toast('🛟 기기 백업에서 항목 ' + n + '개를 되살렸어요');
  }

  function node() {
    var D = d();
    if (!D) return null;
    if (!D.v23sb || typeof D.v23sb !== 'object') D.v23sb = {};
    var s = D.v23sb;
    if (!s.items || typeof s.items !== 'object') s.items = {};
    if (!s.counts || typeof s.counts !== 'object') s.counts = {};
    if (!s.at || typeof s.at !== 'object') s.at = {};
    if (!s.baseAllowance || typeof s.baseAllowance !== 'object') s.baseAllowance = {};
    if (!s.baseAt || typeof s.baseAt !== 'object') s.baseAt = {};
    return s;
  }
  function baseOf(kid) { var s = node(); return s ? num(s.baseAllowance[kid]) : 0; }
  function setBase(kid, v, ts) {
    if (!isParent()) return false;          /* 저장 함수 자체에서 한 번 더 잠근다 */
    var s = node(); if (!s) return false;
    s.baseAllowance[kid] = Math.max(0, Math.round(num(v)));
    s.baseAt[kid] = ts || nowMs();
    return true;
  }
  /* 점수는 kind 로 부호를 정한다(항목에 -1 처럼 저장돼 있어도 안전) */
  function ptsOf(it) {
    var n = Math.abs(num(it && it.pts));
    if (!n) n = 1;
    return (it && it.kind === 'minus') ? -n : n;
  }
  function itemsOf(kind) {
    var s = node(); if (!s) return [];
    return Object.keys(s.items).map(function (k) { var x = s.items[k]; x._id = k; return x; })
      .filter(function (x) { return x && !x.del && x.kind === kind && String(x.title || '').trim(); })
      .sort(function (a, b) { return (num(a.order) || num(a.at)) - (num(b.order) || num(b.at)); });
  }
  function countOf(month, kid, itemId) {
    var s = node();
    var m = s && s.counts[month];
    var k = m && m[kid];
    var v = k && k[itemId];
    return num(v);
  }
  function bump(month, kid, itemId, delta) {
    if (!isParent()) return 0;              /* 저장 함수 자체에서 한 번 더 잠근다 */
    var s = node(); if (!s) return 0;
    if (!s.counts[month]) s.counts[month] = {};
    if (!s.counts[month][kid]) s.counts[month][kid] = {};
    if (!s.at[month]) s.at[month] = {};
    var cur = num(s.counts[month][kid][itemId]);
    var next = Math.max(0, Math.min(99, cur + delta));
    s.counts[month][kid][itemId] = next;
    s.at[month][kid] = nowMs();
    save('count');
    return next;
  }
  /* 한 달·한 아이의 점수 합계 */
  function scoreOf(month, kid) {
    var plus = 0, minus = 0, rows = [];
    ['plus', 'minus'].forEach(function (kind) {
      itemsOf(kind).forEach(function (it) {
        var c = countOf(month, kid, it._id);
        var pts = ptsOf(it);
        if (c > 0) { if (kind === 'plus') plus += pts * c; else minus += pts * c; }
        rows.push({ id: it._id, kind: kind, title: it.title, pts: pts, count: c, total: (pts * c) || 0 });
      });
    });
    var total = plus + minus;
    if (!total) total = 0;
    return { plus: plus, minus: minus, total: total, rows: rows, varAmt: total * WON_PER_PT };
  }
  function expectedOf(month, kid) {
    var s = scoreOf(month, kid);
    var base = baseOf(kid);
    var has = base > 0;
    var raw = has ? base + s.varAmt : 0;
    return { base: base, has: has, varAmt: s.varAmt, total: s.total, expected: Math.max(0, raw), clamped: has && raw < 0 };
  }

  function ptTxt(n) { return (n > 0 ? '+' : '') + com(n) + '점'; }
  function wonTxt(n) { return (n > 0 ? '+' : (n < 0 ? '-' : '')) + com(Math.abs(n)) + '원'; }

  /* 총 상점 +X점 / 총 벌점 -Y점 → 총 Z점 (변동 ±W원) */
  function formulaLine(s) {
    return '총 상점 ' + ptTxt(s.plus) + ' / 총 벌점 ' + ptTxt(s.minus) + ' → 총 ' + ptTxt(s.total) +
      ' <em>(' + (s.varAmt === 0 ? '변동 없음' : wonTxt(s.varAmt)) + ')</em>';
  }
  /* 기본 용돈 + 변동액 = 다음 달 예상 용돈 */
  function eqLine(e) {
    if (!e.has) {
      return '기본 용돈 미설정 · 기본 용돈을 정하면 ' + nextMonthLabel(curMonth()) + ' 예상 용돈까지 계산해 드려요' +
        (e.varAmt === 0 ? '' : ' (현재 변동 ' + wonTxt(e.varAmt) + ')');
    }
    return '기본 용돈 ' + com(e.base) + '원 + 변동 ' + (e.varAmt === 0 ? '0원' : wonTxt(e.varAmt)) +
      ' = ' + nextMonthLabel(curMonth()) + ' 예상 ' + com(e.expected) + '원';
  }

  /* ---------------- 구성원 ---------------- */
  function members() { try { return (F && F.members) ? F.members() : []; } catch (e) { return []; } }
  function memberOf(kid) {
    var ms = members(), i;
    for (i = 0; i < ms.length; i++) if (ms[i] && ms[i].id === kid && !ms[i].d) return ms[i];
    /* 아이디가 다르면 이름으로 찾는다 — 중복 계정(감자지율 등)은 제외 */
    var alt = (kid === KIDS[0].id) ? KIDS[0].nm : KIDS[1].nm;
    var other = (kid === KIDS[0].id) ? KIDS[1].nm : KIDS[0].nm;
    var cand = ms.filter(function (m) {
      if (!m || m.d || m.dup) return false;
      var nm = String(m.name || '');
      if (/중복|감자/.test(nm)) return false;         /* 중복 계정 제외 */
      if (nm.indexOf(other) >= 0) return false;        /* 다른 아이 계정 제외 */
      return nm.indexOf(alt) >= 0;
    });
    cand.sort(function (a, b) { return (a.name === alt ? 0 : 1) - (b.name === alt ? 0 : 1); });
    return cand[0] || null;
  }
  function kidName(kid) {
    var m = memberOf(kid);
    var nm = String((m && m.name) || '');
    var k = (kid === KIDS[0].id) ? KIDS[0] : KIDS[1];
    /* 390px 화면에서 두 줄로 뻐지지 않게 '지섭·지율'로 짧게 — 닉네임('멋쟁이 지율')에
       이름이 들어 있으면 이름만 보여 준다 */
    if (nm && nm.indexOf(k.nm) >= 0) return k.nm;
    return nm || k.nm;
  }
  function kidEmoji(kid) { var m = memberOf(kid); return (m && m.emoji) || '👦'; }
  function me() { try { return (F && F.me) ? F.me() : null; } catch (e) { return null; } }
  /* 이중 잠금 — ① 부모 아이디인가 ② 역할이 아빠·엄마인가 */
  function isParent() {
    var m = me();
    if (!m || !m.id) return false;
    if (!PARENT_IDS[String(m.id)]) return false;
    return (m.role === '아빠' || m.role === '엄마');
  }
  function myKids() {
    /* 접속한 아이가 자기 화면에서 보는 대상 */
    var m = me();
    if (!m) return KID_IDS.slice();
    for (var i = 0; i < KID_IDS.length; i++) {
      var mem = memberOf(KID_IDS[i]);
      if (mem && mem.id === m.id) return [KID_IDS[i]];
      if (m.name && String(m.name).indexOf(KIDS[i].nm) >= 0 && !/중복|감자/.test(m.name)) return [KID_IDS[i]];
    }
    return KID_IDS.slice();
  }
  function curMonth() { return selMonth || thisMonth(); }
  function nextMonthLabel(m) { return monthKo(shiftMonth(m, 1)); }

  /* ============================================================
     1) 일정 > 🏅 상벌점 — 종합 점수판 + 상점/벌점 표
     ============================================================ */
  function boardHtml() {
    var m = curMonth(), base = thisMonth();
    var html = '';

    /* 안내 문구 — 요구사항 그대로 명시 */
    html += '<div class="v23sb-guide">' +
      '<b>이 상벌점은 다음 달 용돈에 대한 기준이 됩니다.</b>' +
      '<span>1점 = 1,000원 변동</span>' +
      '<span class="eg">예) <em class="up">+5점</em>이면 다음 달 용돈 <em class="up">+5,000원</em>, ' +
      '<em class="dn">-5점</em>이면 <em class="dn">-5,000원</em></span>' +
      '</div>';

    /* ── 상단 종합 점수판 (지섭·지율 각각) ── */
    html += '<div class="v23sb-score">' + KIDS.map(function (k) {
      var s = scoreOf(m, k.id);
      var up = s.total > 0, dn = s.total < 0;
      return '<div class="v23sb-sc' + (k.id === selKid ? ' on' : '') + (up ? ' up' : (dn ? ' dn' : '')) + '">' +
        '<div class="v23sb-sc-h"><span class="av">' + kidEmoji(k.id) + '</span><b>' + esc(kidName(k.id)) + '</b>' +
        '<span class="mo">' + monthKo(m) + '</span></div>' +
        '<div class="v23sb-sc-pt">' + ptTxt(s.total) + '</div>' +
        '<div class="v23sb-sc-sub">' +
        '<span class="p">🏅 상점 <b>' + ptTxt(s.plus) + '</b></span>' +
        '<span class="n">⚠️ 벌점 <b>' + ptTxt(s.minus) + '</b></span>' +
        '</div>' +
        '<div class="v23sb-sc-var">' + nextMonthLabel(m) + ' 용돈 <b>' + (s.varAmt === 0 ? '변동 없음' : wonTxt(s.varAmt)) + '</b></div>' +
        '</div>';
    }).join('') + '</div>';

    /* ── 계산식 — 총 상점/벌점/총점/변동액 → 다음 달 예상 용돈 ── */
    html += '<div class="v23sb-formula">' + KIDS.map(function (k) {
      var s = scoreOf(m, k.id), e = expectedOf(m, k.id);
      return '<div class="v23sb-fm' + (s.total > 0 ? ' up' : (s.total < 0 ? ' dn' : '')) + '">' +
        '<div class="fm1"><span class="av">' + kidEmoji(k.id) + '</span><b>' + esc(kidName(k.id)) + '</b>' +
        '<span class="fo">' + formulaLine(s) + '</span></div>' +
        '<div class="fm2' + (e.has ? '' : ' off') + '">' + eqLine(e) + '</div>' +
        '</div>';
    }).join('') + '</div>';

    /* ── 월 기본 용돈 — 부모는 점수판 바로 아래에서 크게 입력 ── */
    html += baseHtml(m);

    /* ── 아이 전환 탭 + 월 전환 ── */
    html += '<div class="v23sb-bar">' +
      '<div class="v23sb-kids" id="v23SbKids">' + KIDS.map(function (k) {
        return '<button type="button" data-v23sb-kid="' + k.id + '" class="' + (k.id === selKid ? 'on' : '') + '">' +
          kidEmoji(k.id) + ' ' + esc(kidName(k.id)) + '</button>';
      }).join('') + '</div>' +
      '<div class="v23sb-month">' +
      '<button type="button" data-v23sb-m="-1" aria-label="이전 달">◀</button>' +
      '<b>' + m + '</b>' +
      '<button type="button" data-v23sb-m="1" aria-label="다음 달">▶</button>' +
      '</div>' +
      '</div>' +
      (m !== base ? '<button type="button" class="v23sb-tomonth" data-v23sb-m="0">이번 달(' + base + ')로</button>' : '');

    /* ── 상점 표 / 벌점 표 ── */
    html += '<div id="v23SbTables">' + tablesHtml(m) + '</div>';

    /* ── 기기 자동 백업 안내 ── */
    html += backupHtml();

    return html;
  }

  function tableHtml(kind, month, kid) {
    var list = itemsOf(kind);
    var plus = kind === 'plus';
    var parent = isParent();
    var sub = 0;
    var rows = '';

    if (!list.length) {
      rows = '<tr class="v23sb-empty-row"><td colspan="4">' +
        (parent
          ? '아직 ' + (plus ? '상점' : '벌점') + ' 항목이 없어요. 아래 <b>' + (plus ? '＋ 상점' : '＋ 벌점') + ' 항목 추가</b>를 눌러 만들어 주세요. (개수 제한 없음)'
          : '엄마·아빠가 ' + (plus ? '상점' : '벌점') + ' 항목을 추가하면 여기에 보여요.') +
        '</td></tr>';
    } else {
      rows = list.map(function (it) {
        var c = countOf(month, kid, it._id);
        var pts = ptsOf(it);
        sub += pts * c;
        return '<tr data-row="' + esc(it._id) + '">' +
          '<td class="v23sb-c-name">' +
          (parent
            ? '<textarea class="v23sb-in v23sb-title" rows="2" maxlength="20" data-v23sb-title="' + esc(it._id) + '" aria-label="항목 이름">' + esc(it.title) + '</textarea>' +
            '<button type="button" class="v23sb-x" data-v23sb-del="' + esc(it._id) + '" aria-label="항목 삭제">✕</button>'
            : '<span class="v23sb-nm">' + esc(it.title) + '</span>') +
          '</td>' +
          '<td class="v23sb-c-pt">' +
          (parent
            ? '<input class="v23sb-in n" type="number" inputmode="numeric" min="1" max="50" step="1" value="' + Math.abs(pts) + '" data-v23sb-pts="' + esc(it._id) + '" aria-label="점수">'
            : '<span>' + Math.abs(pts) + '</span>') +
          '<span class="u">점</span></td>' +
          '<td class="v23sb-c-cnt">' +
          (parent ? '<button type="button" class="v23sb-m1" data-v23sb-c="' + esc(it._id) + ':-1" aria-label="1회 줄이기">−</button>' : '') +
          '<b>' + c + '회</b>' +
          (parent ? '<button type="button" class="v23sb-p1" data-v23sb-c="' + esc(it._id) + ':1" aria-label="1회 더하기">＋1회</button>' : '') +
          '</td>' +
          '<td class="v23sb-c-sum">' + (c > 0
            ? '<b>' + ptTxt(pts * c) + '</b><small>' + wonTxt(pts * c * WON_PER_PT) + '</small>'
            : '<b>–</b>') + '</td>' +
          '</tr>';
      }).join('');
    }

    return '<div class="v23sb-tb ' + (plus ? 'plus' : 'minus') + '">' +
      '<div class="v23sb-tb-h"><b>' + (plus ? '🏅 상점' : '⚠️ 벌점') + '</b>' +
      '<span class="sum">합계 ' + ptTxt(sub) + '</span></div>' +
      '<table class="v23sb-tbl"><thead><tr>' +
      '<th class="c-name">항목</th><th class="c-pt">점수</th><th class="c-cnt">누적 횟수</th><th class="c-sum">합계<small>점·원</small></th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table>' +
      (parent
        ? '<button type="button" class="v23sb-addbtn" data-v23sb-add="' + kind + '">＋ ' + (plus ? '상점' : '벌점') + ' 항목 추가</button>'
        : '') +
      '</div>';
  }

  function tablesHtml(month) {
    return tableHtml('plus', month, selKid) + tableHtml('minus', month, selKid);
  }

  function baseHtml(m) {
    m = m || curMonth();
    var parent = isParent();
    var rows = KIDS.map(function (k) {
      var e = expectedOf(m, k.id);
      if (parent) {
        return '<div class="v23sb-base-row"><label>' + kidEmoji(k.id) + ' ' + esc(kidName(k.id)) + '</label>' +
          '<input type="number" inputmode="numeric" min="0" max="1000000" step="1000" value="' + baseOf(k.id) + '" data-v23sb-base="' + k.id + '" aria-label="' + esc(kidName(k.id)) + ' 기본 용돈">' +
          '<span class="u">원</span></div>' +
          '<div class="v23sb-base-eq">' + eqLine(e) + '</div>';
      }
      return '<div class="v23sb-base-row"><label>' + kidEmoji(k.id) + ' ' + esc(kidName(k.id)) + '</label>' +
        '<b class="v23sb-base-v">' + (baseOf(k.id) > 0 ? com(baseOf(k.id)) + '원' : '미설정') + '</b></div>' +
        '<div class="v23sb-base-eq">' + eqLine(e) + '</div>';
    }).join('');
    return '<div class="v23sb-base' + (parent ? ' parent' : '') + '">' +
      '<div class="v23sb-base-h">💰 월 기본 용돈 <span>' +
      (parent ? '엄마·아빠만 바꿀 수 있어요 — 입력하고 저장하면 바로 반영돼요' : '엄마·아빠가 정해요') +
      ' · 다음 달 예상 용돈 = 기본 용돈 + 점수 변동</span></div>' +
      rows +
      (parent ? '<button type="button" class="v23sb-base-save" data-v23sb-basesave="1">기본 용돈 저장</button>' : '') +
      '</div>';
  }

  /* 기기 자동 백업 상태 — 삭제(del:1)한 항목도 함께 보관 */
  function backupHtml() {
    var last = lastSnap();
    var parent = isParent();
    var when = '', cnt = 0, del = 0;
    if (last) {
      var x = new Date(last.at);
      when = (x.getMonth() + 1) + '/' + x.getDate() + ' ' + pad2(x.getHours()) + ':' + pad2(x.getMinutes());
      try {
        var j = JSON.parse(last.json);
        var items = (j && j.items) || {};
        Object.keys(items).forEach(function (id) { cnt++; if (items[id] && items[id].del) del++; });
      } catch (e) {}
    }
    return '<div class="v23sb-bk">' +
      '<div class="bk-t">🛟 기기 자동 백업' +
      (last ? ' · 최근 ' + when + ' · 항목 ' + cnt + '개' + (del ? '(삭제 ' + del + '포함)' : '') + ' 보관' : ' · 아직 없음') +
      '</div>' +
      '<div class="bk-s">바꿀 때마다 이 기기 브라우저에 최근 스냅샷 ' + SNAP_MAX + '개를 남겨요. ' +
      '항목을 삭제해도 기록은 지우지 않고 <b>del</b> 표시만 남겨 지난 달 점수와 복구가 그대로 남아요.</div>' +
      (parent && last ? '<button type="button" class="v23sb-bk-btn" data-v23sb-restore="1">기기 백업에서 빠진 항목 되살리기</button>' : '') +
      '</div>';
  }

  function renderBoard() {
    var box = $('v23SbBoardCard');
    if (!box) return;
    var body = $('v23SbBoardBody');
    if (!body) return;
    var html = boardHtml();
    if (body.__sig !== html) { body.__sig = html; body.innerHTML = html; }
    var sub = $('v23SbBoardSub');
    if (sub) {
      var tot = KID_IDS.map(function (k) { return ptTxt(scoreOf(curMonth(), k).total); }).join(' / ');
      sub.textContent = monthKo(curMonth()) + ' ' + tot;
    }
  }

  /* ============================================================
     2) 홈 배너 + 미쁠 안내
     ============================================================ */
  function homeTiles() {
    var m = curMonth();
    return '<div class="v23sb-hgrid">' + KIDS.map(function (k) {
      var s = scoreOf(m, k.id), e = expectedOf(m, k.id);
      return '<div class="v23sb-hc' + (s.total > 0 ? ' up' : (s.total < 0 ? ' dn' : '')) + '">' +
        '<div class="hc-h"><span class="av">' + kidEmoji(k.id) + '</span>' + esc(kidName(k.id)) + '</div>' +
        '<div class="hc-pt">' + ptTxt(s.total) + '</div>' +
        '<div class="hc-fo">총 상점 ' + ptTxt(s.plus) + ' / 총 벌점 ' + ptTxt(s.minus) +
        ' → 총 <b>' + ptTxt(s.total) + '</b> (' + (s.varAmt === 0 ? '변동 없음' : wonTxt(s.varAmt)) + ')</div>' +
        '<div class="hc-var">' + monthKo(shiftMonth(m, 1)) + ' 용돈 <b>' + (s.varAmt === 0 ? '변동 없음' : wonTxt(s.varAmt)) + '</b></div>' +
        '<div class="hc-exp">' + (e.has
          ? '<span>기본 ' + com(e.base) + '원</span><span>' + (e.varAmt === 0 ? '+ 0원' : (e.varAmt > 0 ? '+ ' : '- ') + com(Math.abs(e.varAmt)) + '원') + '</span><span>= ' + com(e.expected) + '원</span>'
          : '기본 용돈 미설정') + '</div>' +
        '</div>';
    }).join('') + '</div>';
  }
  function mipText() {
    var m = curMonth();
    var anyBase = false;
    var parts = KIDS.map(function (k) {
      var s = scoreOf(m, k.id), e = expectedOf(m, k.id);
      var who = esc(kidName(k.id));
      var diff = s.varAmt === 0 ? '(변동 없음)' : '(' + wonTxt(s.varAmt) + ')';
      if (e.has) { anyBase = true; return who + '이는 다음 달 용돈이 ' + com(e.expected) + '원' + diff; }
      return who + '이는 ' + (s.varAmt === 0 ? '변동 없음' : wonTxt(s.varAmt) + ' 변동');
    });
    if (anyBase) {
      return '이 상벌점은 다음 달 용돈 기준이에요. 현재 점수 기준 ' + parts.join(', ') + '으로 예상됩니다.';
    }
    return '이 상벌점은 다음 달 용돈 기준이에요. 현재 점수 기준 ' + parts.join(', ') +
      '이에요. 기본 용돈을 정하면 예상 금액까지 보여 드릴게요.';
  }
  function renderHome() {
    var box = $('v23SbHomeCard');
    if (!box) return;
    var grid = $('v23SbHomeGrid');
    var txt = $('v23SbMipTxt');
    var sub = $('v23SbHomeSub');
    var h = homeTiles();
    if (grid && grid.__sig !== h) { grid.__sig = h; grid.innerHTML = h; }
    if (txt) { var t = mipText(); if (txt.textContent !== t) txt.textContent = t; }
    if (sub) sub.textContent = monthFullKo(curMonth()) + ' 기준';
  }

  /* ============================================================
     3) 기록 > 💰 용돈기입장 상단 안내
     ============================================================ */
  function renderMoneyNote() {
    var box = $('v23SbMoneyNote');
    if (!box) return;
    var m = curMonth();
    /* 가족 모두 지섭·지율 둘의 점수와 다음 달 예상 용돈을 함께 본다 */
    var body = KID_IDS.map(function (k) {
      var s = scoreOf(m, k), e = expectedOf(m, k);
      return '<div class="v23sb-mn-row">' +
        '<span class="av">' + kidEmoji(k) + '</span>' +
        '<b>' + esc(kidName(k)) + '</b>' +
        '<span class="pt' + (s.total > 0 ? ' up' : (s.total < 0 ? ' dn' : '')) + '">' + ptTxt(s.total) + '</span>' +
        '<span class="var">' + monthKo(shiftMonth(m, 1)) + ' 용돈 <b>' + (s.varAmt === 0 ? '변동 없음' : wonTxt(s.varAmt)) + '</b></span>' +
        '<span class="exp">' + (e.has ? '예상 ' + com(e.expected) + '원' : '기본 용돈 미설정') + '</span>' +
        '</div>' +
        '<div class="v23sb-mn-fo">' + formulaLine(s) + '</div>' +
        '<div class="v23sb-mn-eq">' + eqLine(e) + '</div>';
    }).join('');
    var html = '<div class="v23sb-mn">' +
      '<div class="v23sb-mn-h">🏅 이번 달 상벌점 → 다음 달 용돈 <span class="lb">' + m + '</span></div>' +
      body +
      '<div class="v23sb-mn-note">이 상벌점은 다음 달 용돈에 대한 기준이 됩니다. · 1점 = 1,000원</div>' +
      '<button type="button" class="v23sb-mn-go" data-v23sb-go="1">상벌점 자세히 보기 ›</button>' +
      '</div>';
    if (box.__sig !== html) { box.__sig = html; box.innerHTML = html; }
  }

  /* ============================================================
     카드 만들기·자리 잡기
     ============================================================ */
  function ensure() {
    var D = d();
    if (!D) return false;

    /* 구버전 v9 상벌점 카드(DOC.v9.sb 장부)는 화면에서 완전히 치운다 —
       상벌점은 V23 단일 장부(DOC.v23sb)만 보여 준다. 데이터(v9.sb)는 지우지 않는다. */
    var legacy = $('v9SbCard');
    if (legacy && legacy.parentNode) legacy.parentNode.removeChild(legacy);

    /* (1) 일정 > 상벌점 패널 최상단 */
    if (!$('v23SbBoardCard')) {
      var pane = $('pane-sched-sb');
      var host = pane || $('view-sched') || $('view-home');
      if (!host) return false;
      var c = DOC_.createElement('div');
      c.id = 'v23SbBoardCard';
      c.className = 'card v23sb';
      c.innerHTML = '<div class="card-head"><h2>🏅 상벌점 · 다음 달 용돈</h2>' +
        '<span class="sub" id="v23SbBoardSub">1점 = 1,000원</span></div>' +
        '<div id="v23SbBoardBody"></div>';
      if (pane) pane.insertBefore(c, pane.firstChild);
      else host.appendChild(c);
    }

    /* (2) 홈 배너 */
    if (!$('v23SbHomeCard')) {
      var home = $('view-home');
      if (home) {
        var hc = DOC_.createElement('div');
        hc.id = 'v23SbHomeCard';
        hc.className = 'card v23sb-home';
        hc.innerHTML = '<div class="card-head"><h2>🏅 상벌점 · 다음 달 용돈</h2>' +
          '<span class="sub" id="v23SbHomeSub">–</span></div>' +
          '<div id="v23SbHomeGrid"></div>' +
          '<div class="v23sb-mip">' +
          '<img src="./mippeul-avatar.png" alt="미쁠" class="v23sb-mip-av">' +
          '<div class="v23sb-mip-tx"><b>미쁠</b><span id="v23SbMipTxt">–</span></div>' +
          '</div>' +
          '<button type="button" class="v23sb-go" data-v23sb-go="1">상벌점 관리 ›</button>';
        home.appendChild(hc);
      }
    }

    /* (3) 용돈기입장 상단 안내 — moveMoney() 가 카드를 통째로 옮겨도
       #mnList 를 따라가면 원래 카드를 정확히 찾는다(이중 안전) */
    if (!$('v23SbMoneyNote')) {
      var listEl = $('mnList');
      var moneyCard = listEl ? (listEl.closest ? listEl.closest('.card') : null) : null;
      if (!moneyCard) moneyCard = DOC_.querySelector('#life-money .card') || DOC_.querySelector('#pane-record-money .card');
      if (moneyCard) {
        var note = DOC_.createElement('div');
        note.id = 'v23SbMoneyNote';
        var headEl = moneyCard.querySelector('.card-head');
        moneyCard.insertBefore(note, headEl ? headEl.nextSibling : moneyCard.firstChild);
      }
    }
    return true;
  }

  /* 홈에서 히어로·주변 배너 바로 아래에 고정 */
  function pinHome() {
    var el = $('v23SbHomeCard'), home = $('view-home');
    if (!el || !home || el.parentNode !== home) return;
    var anchor = $('v22AroundBanner');
    if (!anchor || anchor.parentNode !== home) anchor = $('v10Hero');
    if (!anchor || anchor.parentNode !== home) return;
    if (el.previousElementSibling !== anchor) home.insertBefore(el, anchor.nextSibling);
  }

  /* 상벌점 패널 안에서 맨 위로 */
  function pinBoard() {
    var el = $('v23SbBoardCard');
    var pane = $('pane-sched-sb');
    if (!el || !pane) return;
    if (el.parentNode !== pane) { pane.insertBefore(el, pane.firstChild); return; }
    if (pane.firstElementChild !== el) pane.insertBefore(el, pane.firstChild);
  }

  function render() {
    if (!ON) return;
    ensure();
    pinHome();
    pinBoard();
    renderBoard();
    renderHome();
    renderMoneyNote();
  }

  /* ============================================================
     동작 — 추가·수정·삭제·횟수·기본 용돈
     ============================================================ */
  function toast(msg) { try { if (F && F.toast) F.toast(msg); } catch (e) {} }
  /* 기본 용돈 입력은 부모만 — 입력창 자체도 부모에게만 그려진다(이중 잠금) */
  function guardBase() {
    if (isParent()) return true;
    toast('기본 용돈은 엄마·아빠만 정할 수 있어요');
    return false;
  }

  function addSheet(kind) {
    var plus = kind !== 'minus';
    var open = (F && F.openSheet) ? F.openSheet : null;
    if (!open) return;
    open('<h3>' + (plus ? '＋ 상점 항목 추가' : '＋ 벌점 항목 추가') + '</h3>' +
      '<div class="sdesc">항목 이름과 점수를 정해 주세요. 1점 = 1,000원 변동이고, 이번 달 점수가 다음 달 용돈 기준이 돼요.</div>' +
      '<div class="form-row"><label>항목 이름</label>' +
      '<input class="field" id="v23SbNewTitle" maxlength="20" placeholder="' + (plus ? '예: 숙제 먼저 하기' : '예: 스마트폰 과사용') + '"></div>' +
      '<div class="form-row"><label>점수 (1~50점)</label>' +
      '<input class="field" id="v23SbNewPts" type="number" inputmode="numeric" min="1" max="50" step="1" value="1"></div>' +
      '<div class="v23sb-preview" id="v23SbNewPrev">' + (plus ? '+1점 = +1,000원' : '-1점 = -1,000원') + '</div>' +
      '<div style="display:flex;gap:8px;margin-top:8px">' +
      '<button type="button" class="btn ghost" data-sheet-close style="flex:1">취소</button>' +
      '<button type="button" class="btn" id="v23SbNewSave" style="flex:1.4">추가하기</button></div>');

    var tEl = $('v23SbNewTitle'), pEl = $('v23SbNewPts'), prev = $('v23SbNewPrev');
    var paint = function () {
      var n = Math.abs(num(pEl.value)) || 1;
      var v = n * WON_PER_PT;
      if (prev) prev.textContent = (plus ? '+' : '-') + n + '점 = ' + (plus ? '+' : '-') + com(v) + '원';
    };
    if (pEl) pEl.addEventListener('input', paint);
    paint();
    if (tEl) setTimeout(function () { try { tEl.focus(); } catch (e) {} }, 120);
    if ($('v23SbNewSave')) $('v23SbNewSave').onclick = function () {
      var title = (tEl.value || '').trim();
      if (!title) { toast('항목 이름을 적어 주세요'); tEl.focus(); return; }
      var n = Math.abs(num(pEl.value)) || 1;
      if (n < 1) n = 1;
      if (n > 50) n = 50;
      var s = node();
      var id = 'sb' + nowMs().toString(36) + Math.random().toString(36).slice(2, 4);
      s.items[id] = {
        id: id, kind: plus ? 'plus' : 'minus', title: title.slice(0, 20),
        pts: plus ? n : -n, order: nowMs(), del: 0, at: nowMs(), by: (me() || {}).id || ''
      };
      save('add');
      try { F.closeSheet(); } catch (e) {}
      render();
      toast((plus ? '🏅 상점' : '⚠️ 벌점') + ' 항목 "' + title + '"을(를) 추가했어요');
    };
  }

  function goBoard() {
    try {
      if (global.FAMNAV && global.FAMNAV.go) { global.FAMNAV.go('sched', 'sb'); }
      else if (F && F.view) F.view('sched');
      setTimeout(function () {
        try {
          var el = $('v23SbBoardCard');
          if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
        } catch (e) {}
      }, 260);
    } catch (e) {}
  }

  function onClick(e) {
    if (!ON || !e.target || !e.target.closest) return;
    var t = e.target;

    var kidBtn = t.closest('[data-v23sb-kid]');
    if (kidBtn) {
      selKid = kidBtn.getAttribute('data-v23sb-kid');
      renderBoard();
      return;
    }
    var mBtn = t.closest('[data-v23sb-m]');
    if (mBtn) {
      var dlt = Number(mBtn.getAttribute('data-v23sb-m'));
      selMonth = dlt === 0 ? thisMonth() : shiftMonth(curMonth(), dlt);
      renderBoard(); renderHome(); renderMoneyNote();
      return;
    }
    if (t.closest('[data-v23sb-go]')) { goBoard(); return; }
    if (t.closest('[data-v23sb-restore]')) { restoreSnap(); return; }

    var addBtn = t.closest('[data-v23sb-add]');
    if (addBtn) {
      if (!isParent()) { toast('항목 추가는 엄마·아빠만 할 수 있어요'); return; }
      addSheet(addBtn.getAttribute('data-v23sb-add'));
      return;
    }
    var cntBtn = t.closest('[data-v23sb-c]');
    if (cntBtn) {
      if (!isParent()) { toast('횟수 조정은 엄마·아빠만 할 수 있어요'); return; }
      var p = String(cntBtn.getAttribute('data-v23sb-c')).split(':');
      var n = bump(curMonth(), selKid, p[0], Number(p[1]));
      render();
      return;
    }
    var delBtn = t.closest('[data-v23sb-del]');
    if (delBtn) {
      if (!isParent()) { toast('항목 삭제는 엄마·아빠만 할 수 있어요'); return; }
      var id = delBtn.getAttribute('data-v23sb-del');
      var s = node();
      var it = s && s.items[id];
      if (!it) return;
      if (!confirm('"' + it.title + '" 항목을 삭제할까요?\n지난 달 점수는 그대로 남고, 항목 기록도 지우지 않고 목록에서만 뻐집니다(백업에서 되살릴 수 있어요).')) return;
      it.del = 1; it.at = nowMs();
      save('del'); render();
      toast('항목을 삭제했어요 — 기록은 보관돼요');
      return;
    }
    var saveBase = t.closest('[data-v23sb-basesave]');
    if (saveBase) {
      if (!guardBase()) return;
      var ts = nowMs();
      Array.prototype.forEach.call(DOC_.querySelectorAll('[data-v23sb-base]'), function (inp) {
        setBase(inp.getAttribute('data-v23sb-base'), num(inp.value), ts);
      });
      save('base'); render();
      toast('기본 용돈을 저장했어요 — 다음 달 예상 용돈에 반영됩니다');
      return;
    }
  }

  function onChange(e) {
    if (!ON || !e.target || !e.target.closest) return;
    var t = e.target;
    var titleIn = t.closest('[data-v23sb-title]');
    var ptsIn = t.closest('[data-v23sb-pts]');
    var baseIn = t.closest('[data-v23sb-base]');
    if (!titleIn && !ptsIn && !baseIn) return;
    var s = node(); if (!s) return;
    if (!isParent()) { toast('상벌점은 엄마·아빠만 바꿀 수 있어요'); render(); return; }
    if (titleIn) {
      var id = titleIn.getAttribute('data-v23sb-title');
      var it = s.items[id];
      if (!it) return;
      var v = String(titleIn.value || '').trim().slice(0, 20);
      if (!v) { toast('항목 이름을 비울 수 없어요'); render(); return; }
      it.title = v; it.at = nowMs(); save('edit'); render();
      return;
    }
    if (ptsIn) {
      var id2 = ptsIn.getAttribute('data-v23sb-pts');
      var it2 = s.items[id2];
      if (!it2) return;
      var n = Math.abs(num(ptsIn.value)) || 1;
      if (n > 50) n = 50;
      it2.pts = (it2.kind === 'minus') ? -n : n;
      it2.at = nowMs(); save('edit'); render();
      return;
    }
    if (baseIn) {
      var k = baseIn.getAttribute('data-v23sb-base');
      if (!setBase(k, num(baseIn.value))) return;
      save('base'); renderHome(); renderMoneyNote(); renderBoard();
    }
  }

  /* ============================================================
     연결
     ============================================================ */
  function mount(FAM) {
    if (ON) return;
    F = FAM; ON = true;
    ensure();
    render();
  }

  setInterval(function () {
    if (ON) return;
    if (global.FAM && global.FAM.doc && global.FAM.doc() && global.FAM.me && global.FAM.me()) mount(global.FAM);
  }, 1200);

  /* 15초 동기화·다른 탭 이동 뒤에도 숫자가 최신이 되게 */
  var prevRender = global.__FAM_RENDER;
  global.__FAM_RENDER = function () {
    if (prevRender) { try { prevRender(); } catch (e) {} }
    try { render(); } catch (e) { if (global.console) console.warn('v23sb render', e); }
  };
  var prevView = global.__FAM_VIEW;
  global.__FAM_VIEW = function (v) {
    if (prevView) { try { prevView(v); } catch (e) {} }
    try { render(); } catch (e) {}
  };

  DOC_.addEventListener('click', onClick, true);
  DOC_.addEventListener('change', onChange, true);
  setInterval(function () {
    if (!ON) return;
    if (DOC_.hidden) return;
    try { render(); } catch (e) {}
  }, 5000);

  global.FAMSB = {
    mount: mount,
    refresh: render,
    month: curMonth,
    kid: function () { return selKid; },
    score: function (m, kid) { return scoreOf(m || curMonth(), kid || selKid); },
    expected: function (m, kid) { return expectedOf(m || curMonth(), kid || selKid); },
    items: function (kind) { return itemsOf(kind); },
    add: function (kind, title, pts) {
      if (!isParent()) return null;
      var s = node(); if (!s) return null;
      var id = 'sb' + nowMs().toString(36) + Math.random().toString(36).slice(2, 4);
      var n = Math.abs(num(pts)) || 1;
      s.items[id] = { id: id, kind: kind === 'minus' ? 'minus' : 'plus', title: String(title || '').slice(0, 20), pts: kind === 'minus' ? -n : n, order: nowMs(), del: 0, at: nowMs() };
      save('add'); render();
      return id;
    },
    bump: function (itemId, delta) { var n = bump(curMonth(), selKid, itemId, delta); render(); return n; },
    setBase: function (kid, v) { if (!setBase(kid, v)) return false; save('base'); render(); return true; },
    snapshots: function () { return snapList().map(function (x) { return { at: x.at, by: x.by, why: x.why }; }); },
    restore: restoreSnap,
    isParent: isParent,
    KIDS: KIDS
  };
})(window);
