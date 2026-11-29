/* ============================================================================
   우리가족포털 V21 · 📍 아이들 위치·동선 지도 & 타임라인 (v21_locmap.js)
   ----------------------------------------------------------------------------
   상국 님 요청(2026-11-29):
     "우리가족 포털에 지섭 지율이가 위치를 보고하는 내용을 보고 지도에 표시해주는
      기능을 넣어줘. 어디어디어디 갔는지 한눈에 알수 있게해줘. 시간 위치가 나오면 좋겠어"

   ① 위치 기록 누적 — DOC.live(최신 위치)는 그대로 두고, 움직임이 있을 때만
      DOC.locHistory[memberId] 에 { lat, lng, place, time, ts, date } 를 쌓는다.
      (같은 자리 150m 이내는 남기지 않고, 250m 이상 움직였거나 5분이 지나면 남긴다.
       최근 7일 · 구성원별 80개까지만 유지 → DB·데이터 사용량을 가볍게)
      · 기록은 그 사람의 기기가 자기 위치를 올릴 때(pushFromPos) 남긴다.
      · 주소(place)는 역지오코딩이 늦게 도착하므로 setPlace 로 뒤에 채운다.
   ② 지도 — Leaflet 같은 외부 라이브러리 없이 OpenStreetMap 타일 + SVG 경로 +
      번호 마커로 직접 그린다(내장·경량·CDN 차단에도 타임라인은 그대로 동작).
      마커를 누르면 이름 · 시각 · 장소 팝업. 지도는 카드를 펼칠 때만 1회 그린다.
   ③ 타임라인 — ①08:15 파주시 다율동 → ②13:12 파주시 동패동 … 시간순 목록.
      한 줄을 누르면 지도가 그 지점으로 이동하며 팝업을 연다.
   ========================================================================== */
(function (global) {
  'use strict';

  var LS_OPEN = 'sgf_v21_open_v1';
  var MAX_PTS = 120;                   /* 구성원별 보관 개수(최근 120건) */
  var KEEP_MS = 14 * 86400000;         /* 최근 14일 */
  var SAME_M = 150;                    /* 같은 자리로 보는 거리 */
  var MOVE_M = 250;                    /* 이만큼 움직이면 남긴다 */
  var MIN_MS = 5 * 60000;              /* 이동 시 5분 간격 */
  var STAY_MS = 30 * 60000;            /* 같은 자리여도 30분마다 시간·위치 점 찍기 */
  var COLORS = ['#2F6F9E', '#12905F', '#B0863F'];

  var F = null, ON = false;
  var st = { who: 'kids', range: 'today', open: false };
  var mp = { z: 12, c: null, sig: '', pop: null, drag: null };
  var GROUPS = [];

  /* ---------------------------------------------------------------- 기본 */
  function $(id) { return document.getElementById(id); }
  function d() { return F && F.doc(); }
  function me() { return F && F.me(); }
  function esc(s) { return (F && F.esc) ? F.esc(s) : String(s == null ? '' : s); }
  function save() { try { if (F) F.save(); } catch (e) {} }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function hhmm(ts) { var x = new Date(ts); return pad(x.getHours()) + ':' + pad(x.getMinutes()); }
  function ymd(ts) { var x = new Date(ts); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); }
  function dayStart(off) { var x = new Date(); x.setHours(0, 0, 0, 0); return x.getTime() - (off || 0) * 86400000; }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function km(m) { return m >= 1000 ? (m / 1000).toFixed(m >= 10000 ? 0 : 1) + 'km' : Math.round(m) + 'm'; }
  function WD(ts) { return ['일', '월', '화', '수', '목', '금', '토'][new Date(ts).getDay()]; }
  function dayLabel(ts) {
    var x = new Date(ts);
    if (ymd(ts) === ymd(Date.now())) return '오늘';
    if (ymd(ts) === ymd(Date.now() - 86400000)) return '어제';
    return (x.getMonth() + 1) + '월 ' + x.getDate() + '일 (' + WD(ts) + ')';
  }
  function dayTime(ts) { return dayLabel(ts) === '오늘' || dayLabel(ts) === '어제' ? dayLabel(ts) + ' ' + hhmm(ts) : dayLabel(ts) + ' ' + hhmm(ts); }

  function distM(aLat, aLng, bLat, bLng) {
    var R = 6371000, rad = Math.PI / 180;
    var dLat = (bLat - aLat) * rad, dLng = (bLng - aLng) * rad;
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
  }

  /* 긴 주소를 폰 화면 폭에 맞게 줄인다 — '경기도 파주시 다율동 ○○로 12' → '파주시 다율동' */
  var PROV = /^(서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시|경기도|강원특별자치도|강원도|충청북도|충청남도|전북특별자치도|전라북도|전라남도|경상북도|경상남도|제주특별자치도|제주도|대한민국)$/;
  function shortPlace(p) {
    var s = String(p || '').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    var parts = s.split(' ').filter(function (x) { return x && !PROV.test(x); });
    if (!parts.length) return s;
    var dong = '', city = '', fac = '';
    var FAC = /(학교|대학교|병원|마트|역|공원|아파트|마을|센터|학원|도서관|백화점|프라자|약국|은행|체육관|수영장|경찰서|소방서|주차장|터미널|플라자)$/;
    parts.forEach(function (t) {
      if (!dong && t.length <= 8 && /(동|읍|면|리)$/.test(t)) dong = t;
      if (!fac && t.length <= 12 && FAC.test(t) && t !== dong) fac = t;
    });
    parts.forEach(function (t) {
      if (!city && t.length <= 8 && /(시|군|구)$/.test(t)) city = t;
    });
    var spot = fac || dong;
    if (spot) return (city && city !== spot ? city + ' ' : '') + spot;
    return parts.slice(-2).join(' ');
  }

  /* ---------------------------------------------------------------- 1. 기록 */
  function hist(mid) {
    var D = d();
    if (!D) return [];
    if (!D.locHistory) D.locHistory = {};
    var a = D.locHistory[mid];
    if (!Array.isArray(a)) a = D.locHistory[mid] = [];
    return a;
  }
  function prune(arr) {
    if (!arr || !arr.length) return arr;
    var cut = Date.now() - KEEP_MS;
    var out = arr.filter(function (p) { return p && isNum(p.lat) && isNum(p.lng) && (p.ts || 0) >= cut; });
    if (out.length > MAX_PTS) out = out.slice(out.length - MAX_PTS);
    return out;
  }
  /* 이미 알고 있는 장소 이름 재사용 — 역지오코딩이 실패해도 '집·학교' 자리는 이름이 남는다 */
  function knownPlace(mid, lat, lng) {
    var D = d() || {};
    var best = '', bestD = 120;      /* 120m 안이면 같은 자리로 본다 */
    function look(list) {
      (list || []).forEach(function (p) {
        if (!p || !p.place || !isNum(p.lat) || !isNum(p.lng)) return;
        var dd = distM(lat, lng, p.lat, p.lng);
        if (dd < bestD) { bestD = dd; best = p.place; }
      });
    }
    Object.keys(D.locHistory || {}).forEach(function (k) { look(D.locHistory[k]); });
    look(Object.keys(D.live || {}).map(function (k) {
      var l = D.live[k];
      return l ? { lat: l.lat, lng: l.lon, place: l.addr } : null;
    }));
    return best;
  }
  /* 위치 보고 1건 → 동선 이력. 남겼으면 true */
  function record(mid, lat, lon, addr, ts) {
    var D = d();
    if (!D || !mid || !isNum(lat) || !isNum(lon)) return false;
    if (lat === 0 && lon === 0) return false;
    ts = Number(ts) || Date.now();
    var arr = hist(mid);
    var last = arr.length ? arr[arr.length - 1] : null;
    var dist = last ? distM(last.lat, last.lng, lat, lon) : Infinity;
    var dt = last ? ts - (last.ts || 0) : Infinity;
    if (last && dist < SAME_M && dt < STAY_MS) return false;       /* 같은 자리 — 30분 미만이면 생략, 30분마다 점 찍기 */
    if (last && dist < MOVE_M && dt < MIN_MS) return false;        /* 잔떨림 — 남기지 않는다 */
    var place = '';
    if (addr && (!last || dist < 200)) place = addr;               /* 바로 옆이면 지금 주소를 그대로 */
    if (!place) place = knownPlace(mid, lat, lon) || '';
    arr.push({
      lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lon * 1e5) / 1e5,
      place: place || '', time: hhmm(ts), ts: ts, date: ymd(ts)
    });
    D.locHistory[mid] = prune(arr);
    save();
    return true;
  }
  /* 역지오코딩 주소가 늦게 도착하면 그 자리의 빈 place 를 채운다 */
  function setPlace(mid, lat, lon, addr) {
    var D = d();
    if (!D || !mid || !addr || !isNum(lat) || !isNum(lon)) return false;
    var arr = (D.locHistory && D.locHistory[mid]) || [];
    var hit = false;
    for (var i = arr.length - 1; i >= 0 && i >= arr.length - 6; i--) {
      var p = arr[i];
      if (!p || isNum(p.lat) === false) continue;
      if (distM(lat, lon, p.lat, p.lng) > 150) continue;
      if (!p.place) { p.place = addr; hit = true; }
    }
    if (hit) save();
    return hit;
  }

  /* ---------------------------------------------------------------- 2. 데이터 → 화면 */
  function kids() {
    var ms = [];
    try { ms = (F && F.members) ? (F.members() || []) : []; } catch (e) { ms = []; }
    var k = ms.filter(function (m) {
      var nm = String((m && m.name) || ''), rl = String((m && m.role) || '');
      return /지섭|지율/.test(nm) || /아들|딸/.test(rl);
    });
    if (!k.length) k = ms.filter(function (m) { return m && m.role !== '아빠' && m.role !== '엄마'; });
    if (!k.length) k = ms.filter(function (m) { return m; });
    return k;
  }
  function rangeFrom() {
    if (st.range === '1') return dayStart(1);
    if (st.range === '3') return dayStart(2);
    return dayStart(0);
  }
  function rangeTo() {
    if (st.range === '1') return dayStart(0);
    return Date.now() + 120000;
  }
  function series(mid) {
    var D = d() || {};
    var from = rangeFrom(), to = rangeTo(), out = [];
    ((D.locHistory && D.locHistory[mid]) || []).forEach(function (p) {
      if (!p || !isNum(p.lat) || !isNum(p.lng)) return;
      var ts = Number(p.ts) || 0;
      if (ts < from || ts >= to) return;
      out.push({ lat: p.lat, lng: p.lng, place: p.place || '', time: p.time || hhmm(ts), ts: ts, live: false });
    });
    out.sort(function (a, b) { return a.ts - b.ts; });
    /* DOC.live 의 최신 위치도 항상 마지막 점으로 함께 보여 준다 */
    var l = D.live && D.live[mid];
    if (l && isNum(l.lat) && isNum(l.lon) && l.at && l.at >= from && l.at < to) {
      var last = out[out.length - 1];
      var near = last ? distM(last.lat, last.lng, l.lat, l.lon) : Infinity;
      if (!last || near > 60) {
        out.push({
          lat: l.lat, lng: l.lon, place: l.addr || (last ? last.place : ''), time: hhmm(l.at), ts: l.at,
          live: (Date.now() - l.at) < 15 * 60000         /* 15분 안에 온 위치만 '지금'으로 */
        });
      }
    }
    return out;
  }
  function lastKnown(mid) {
    var D = d() || {};
    var arr = (D.locHistory && D.locHistory[mid]) || [];
    var best = null;
    arr.forEach(function (p) { if (p && isNum(p.lat) && isNum(p.lng) && (!best || (p.ts || 0) > (best.ts || 0))) best = p; });
    var l = D.live && D.live[mid];
    if (l && isNum(l.lat) && isNum(l.lon) && l.at && (!best || l.at > (best.ts || 0))) {
      best = { lat: l.lat, lng: l.lon, place: l.addr || '', ts: l.at, time: hhmm(l.at) };
    }
    return best;
  }
  function computeGroups() {
    var ks = kids();
    var sel = st.who === 'kids' ? ks : ks.filter(function (m) { return m.id === st.who; });
    if (!sel.length) sel = ks;
    return sel.map(function (m, i) {
      var idx = -1;
      ks.forEach(function (k, j) { if (k.id === m.id) idx = j; });
      var pts = series(m.id), total = 0;
      for (var j = 1; j < pts.length; j++) total += distM(pts[j - 1].lat, pts[j - 1].lng, pts[j].lat, pts[j].lng);
      return { id: m.id, m: m, color: COLORS[(idx < 0 ? i : idx) % COLORS.length], pts: pts, dist: total, last: lastKnown(m.id) };
    });
  }
  function markers() {
    var out = [];
    GROUPS.forEach(function (g) {
      g.pts.forEach(function (p, i) {
        out.push({
          mid: g.id, num: i + 1, lat: p.lat, lng: p.lng, color: p.live ? '#8C8178' : g.color,
          time: p.time, place: p.place, live: p.live, who: (g.m && g.m.name) || '가족', last: false
        });
      });
      if (!g.pts.length && st.range === 'today' && g.last) {
        out.push({
          mid: g.id, num: 0, lat: g.last.lat, lng: g.last.lng, color: '#9AA4AF',
          time: hhmm(g.last.ts), place: g.last.place, live: false, who: (g.m && g.m.name) || '가족', last: true
        });
      }
    });
    return out;
  }

  /* ---------------------------------------------------------------- 3. 지도(직접 그리기) */
  function projPt(lat, lon, z) {
    var size = 256 * Math.pow(2, z);
    var x = (lon + 180) / 360 * size;
    var s = Math.sin(lat * Math.PI / 180);
    var y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size;
    return { x: x, y: y };
  }
  function unprojPt(x, y, z) {
    var size = 256 * Math.pow(2, z);
    var lng = x / size * 360 - 180;
    var n = Math.PI - 2 * Math.PI * y / size;
    var lat = 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    return { lat: lat, lng: lng };
  }
  function fit(marks, w, h) {
    var minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
    marks.forEach(function (p) {
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
      if (p.lng < minLng) minLng = p.lng;
      if (p.lng > maxLng) maxLng = p.lng;
    });
    var cLat = (minLat + maxLat) / 2, cLng = (minLng + maxLng) / 2;
    var padv = 46;
    var z = 16;
    for (; z > 6; z--) {
      var a = projPt(minLat, minLng, z), b = projPt(maxLat, maxLng, z);
      if (Math.abs(b.x - a.x) <= Math.max(60, w - padv * 2) && Math.abs(b.y - a.y) <= Math.max(50, h - padv * 2)) break;
    }
    return { z: z, c: { lat: cLat, lng: cLng } };
  }
  function paintMap(force) {
    var wrap = $('v21Map'), inner = $('v21Inner');
    if (!wrap || !inner) return;
    var w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h) return;
    var marks = markers();
    var msg = $('v21MapMsg'), pop = $('v21Pop');
    if (!marks.length) {
      inner.innerHTML = '';
      wrap.classList.add('is-empty');
      if (pop) pop.style.display = 'none';
      if (msg) {
        msg.style.display = 'flex';
        msg.innerHTML = st.range === 'today' ? '아직 오늘 위치 보고가 없어요' : '이 기간에는 위치 기록이 없어요';
      }
      mp.sig = '';
      return;
    }
    wrap.classList.remove('is-empty');
    if (msg) msg.style.display = 'none';
    if (!mp.c || force === 'fit') { var f = fit(marks, w, h); mp.z = f.z; mp.c = f.c; }
    var c = projPt(mp.c.lat, mp.c.lng, mp.z);
    var left = c.x - w / 2, top = c.y - h / 2;
    var sig = w + 'x' + h + '|' + mp.z + '|' + mp.c.lat.toFixed(5) + ',' + mp.c.lng.toFixed(5) + '|' +
      marks.map(function (p) { return p.mid + ':' + p.num + ':' + p.lat.toFixed(5) + ':' + p.lng.toFixed(5) + ':' + p.color; }).join(';');
    if (!force && sig === mp.sig) { if (mp.pop) openPop(mp.pop.mid, mp.pop.num, true); return; }
    mp.sig = sig;

    /* 타일 */
    var maxTile = Math.pow(2, mp.z), html = '';
    for (var tx = Math.floor(left / 256); tx <= Math.floor((left + w) / 256); tx++) {
      for (var ty = Math.floor(top / 256); ty <= Math.floor((top + h) / 256); ty++) {
        if (ty < 0 || ty >= maxTile) continue;
        var wx = ((tx % maxTile) + maxTile) % maxTile;
        html += '<img class="v21-tile" alt="" loading="lazy" src="https://tile.openstreetmap.org/' + mp.z + '/' + wx + '/' + ty + '.png" ' +
          'style="left:' + Math.round(tx * 256 - left) + 'px;top:' + Math.round(ty * 256 - top) + 'px" ' +
          'onerror="this.style.visibility=\'hidden\'">';
      }
    }
    /* SVG 경로 */
    var svg = '<svg class="v21-svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true">';
    GROUPS.forEach(function (g) {
      var pts = g.pts.filter(function (p) { return isNum(p.lat) && isNum(p.lng); });
      if (pts.length < 2) return;
      var dd = pts.map(function (p, i) {
        var q = projPt(p.lat, p.lng, mp.z);
        return (i ? 'L' : 'M') + Math.round(q.x - left) + ' ' + Math.round(q.y - top);
      }).join(' ');
      svg += '<path d="' + dd + '" fill="none" stroke="' + g.color + '" stroke-width="3" stroke-dasharray="7 6" ' +
        'stroke-linecap="round" stroke-linejoin="round" opacity=".88"/>';
    });
    svg += '</svg>';
    /* 번호 마커 — 같은 자리에 겹치면 조금씩 비켜 그려 둘 다 보이게 */
    mp.pos = {};
    var placed = [];
    function spread(x, y) {
      var px = x, py = y, guard = 0, hit;
      do {
        hit = false;
        for (var i = 0; i < placed.length; i++) {
          if (Math.abs(placed[i][0] - px) < 18 && Math.abs(placed[i][1] - py) < 18) { hit = true; break; }
        }
        if (hit) { py -= 19; px += 7; }
      } while (hit && (guard++ < 8));
      placed.push([px, py]);
      return { x: px, y: py };
    }
    var pins = marks.map(function (p) {
      var q = projPt(p.lat, p.lng, mp.z), x = Math.round(q.x - left), y = Math.round(q.y - top);
      var s = spread(x, y);
      mp.pos[p.mid + ':' + p.num] = { x: s.x, y: s.y };
      var lab = p.who + ' ' + p.time + (p.place ? ' ' + shortPlace(p.place) : '');
      return '<button type="button" class="v21-pin' + (p.last ? ' last' : '') + (p.live ? ' live' : '') + '" ' +
        'data-mid="' + esc(p.mid) + '" data-num="' + p.num + '" ' +
        'style="left:' + s.x + 'px;top:' + s.y + 'px;--c:' + p.color + '" title="' + esc(lab) + '" aria-label="' + esc(lab) + '">' +
        (p.last ? '<span>·</span>' : (p.live ? '<span>●</span>' : '<span>' + p.num + '</span>')) + '</button>';
    }).join('');
    inner.innerHTML = html + svg + pins;
    if (mp.pop) openPop(mp.pop.mid, mp.pop.num, true);
  }
  function openPop(mid, num, keep) {
    var pop = $('v21Pop'), wrap = $('v21Map');
    if (!pop || !wrap || !mp.c) return;
    var marks = markers(), m = null;
    marks.forEach(function (p) { if (p.mid === mid && p.num === Number(num)) m = p; });
    if (!m) { pop.style.display = 'none'; mp.pop = null; return; }
    var w = wrap.clientWidth, h = wrap.clientHeight;
    var c = projPt(mp.c.lat, mp.c.lng, mp.z), left = c.x - w / 2, top = c.y - h / 2;
    var pos = (mp.pos && mp.pos[m.mid + ':' + m.num]) || null;
    if (!pos) {
      var q0 = projPt(m.lat, m.lng, mp.z);
      pos = { x: Math.round(q0.x - left), y: Math.round(q0.y - top) };
    }
    var x = pos.x, y = pos.y;
    var px = Math.max(92, Math.min(w - 92, x));
    var above = y > 74;
    pop.style.left = px + 'px';
    pop.style.top = (above ? y - 16 : y + 16) + 'px';
    pop.style.transform = above ? 'translate(-50%,-100%)' : 'translate(-50%,0)';
    pop.innerHTML = '<b style="color:' + m.color + '">' + esc(m.who) + '</b> · ' + esc(m.time) +
      (m.live ? ' <span class="v21-badge">지금</span>' : '') +
      (m.last ? ' <span class="v21-badge gray">마지막 기록</span>' : '') +
      '<br><span class="v21-pop-pl">' + esc(m.place ? shortPlace(m.place) : '주소 확인 중') + '</span>';
    pop.style.display = 'block';
    if (!keep) mp.pop = { mid: mid, num: Number(num) };
  }
  function centerOn(mid, num) {
    var marks = markers(), m = null;
    marks.forEach(function (p) { if (p.mid === mid && p.num === Number(num)) m = p; });
    if (!m) return;
    mp.c = { lat: m.lat, lng: m.lng };
    if (mp.z < 14) mp.z = 15;
    mp.pop = { mid: mid, num: Number(num) };
    paintMap(true);
  }
  function wireMap() {
    var wrap = $('v21Map');
    if (!wrap || wrap.__v21wired) return;
    wrap.__v21wired = true;
    wrap.addEventListener('click', function (e) {
      var pin = e.target.closest ? e.target.closest('.v21-pin') : null;
      if (pin) {
        e.preventDefault();
        var mid = pin.getAttribute('data-mid');
        var num = Number(pin.getAttribute('data-num'));
        if (mp.pop && mp.pop.mid === mid && mp.pop.num === num) { mp.pop = null; var pp = $('v21Pop'); if (pp) pp.style.display = 'none'; return; }
        openPop(mid, num);
        return;
      }
      var z = e.target.closest ? e.target.closest('[data-z]') : null;
      if (z) {
        var k = Number(z.getAttribute('data-z'));
        if (k === 0) { mp.c = null; paintMap('fit'); return; }
        mp.z = Math.max(6, Math.min(17, mp.z + k));
        paintMap(true);
        return;
      }
      if (e.target.closest && e.target.closest('.v21-ctr')) return;
      var pop = $('v21Pop');
      if (pop && pop.style.display !== 'none') { pop.style.display = 'none'; mp.pop = null; }
    });
    /* 손가락으로 끌어 옮기기 */
    wrap.addEventListener('pointerdown', function (e) {
      if (!e.target.closest) return;
      if (e.target.closest('.v21-pin') || e.target.closest('.v21-ctr') || e.target.closest('.v21-pop')) return;
      if (!mp.c) return;
      mp.drag = { x: e.clientX, y: e.clientY, c: { lat: mp.c.lat, lng: mp.c.lng }, moved: false };
    });
    wrap.addEventListener('pointermove', function (e) {
      var g = mp.drag;
      if (!g) return;
      var dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.moved && Math.abs(dx) + Math.abs(dy) < 6) return;
      g.moved = true;
      var inner = $('v21Inner');
      if (inner) inner.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    });
    wrap.addEventListener('pointerup', function (e) {
      var g = mp.drag;
      mp.drag = null;
      var inner = $('v21Inner');
      if (inner) inner.style.transform = '';
      if (!g || !g.moved) return;
      var dx = e.clientX - g.x, dy = e.clientY - g.y;
      var p = projPt(g.c.lat, g.c.lng, mp.z);
      mp.c = unprojPt(p.x - dx, p.y - dy, mp.z);
      var pop = $('v21Pop');
      if (pop) { pop.style.display = 'none'; mp.pop = null; }
      paintMap(true);
    });
    wrap.addEventListener('pointercancel', function () {
      mp.drag = null;
      var inner = $('v21Inner');
      if (inner) inner.style.transform = '';
    });
  }

  /* ---------------------------------------------------------------- 4. 카드 그리기 */
  function paintWho() {
    var host = $('v21Who');
    if (!host) return;
    var ks = kids();
    if (!ks.length) { host.innerHTML = ''; return; }
    var html = '<button type="button" data-who="kids" class="' + (st.who === 'kids' ? 'on' : '') + '">👨‍👦 함께</button>';
    ks.forEach(function (m, i) {
      html += '<button type="button" data-who="' + esc(m.id) + '" class="' + (st.who === m.id ? 'on' : '') + '">' +
        '<i style="background:' + COLORS[i % COLORS.length] + '"></i>' + esc(m.emoji || '🧒') + ' ' + esc(m.name) + '</button>';
    });
    if (host.__sig !== html) { host.__sig = html; host.innerHTML = html; }
  }
  function paintRange() {
    var host = $('v21Range');
    if (!host) return;
    Array.prototype.forEach.call(host.querySelectorAll('button[data-r]'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-r') === st.range);
    });
  }
  function paintSub() {
    var sub = $('v21Sub');
    if (!sub) return;
    var n = 0;
    GROUPS.forEach(function (g) { n += g.pts.length; });
    var lab = st.range === 'today' ? '오늘' : (st.range === '1' ? '어제' : '최근 3일');
    sub.textContent = lab + ' · ' + n + '곳';
  }
  function paintTimeline() {
    var box = $('v21Tl');
    if (!box) return;
    var html = '', multi = GROUPS.length > 1;
    GROUPS.forEach(function (g) {
      if (multi) {
        html += '<div class="v21-tg"><i style="background:' + g.color + '"></i>' +
          esc(g.m.emoji || '🧒') + ' ' + esc(g.m.name) +
          '<em>' + (g.pts.length ? (g.pts.length + '곳 · ' + km(g.dist)) : '기록 없음') + '</em></div>';
      }
      if (!g.pts.length) {
        var lk = g.last;
        html += '<div class="v21-empty">' +
          (st.range === 'today' ? '아직 오늘 보고 전' : '이 기간 기록 없음') +
          (lk ? ' · 마지막 기록 ' + esc(dayTime(lk.ts)) + (lk.place ? ' ' + esc(shortPlace(lk.place)) : '') : '') +
          '</div>';
        return;
      }
      var lastDate = '';
      g.pts.forEach(function (p, i) {
        if (st.range !== 'today') {
          var dd = ymd(p.ts);
          if (dd !== lastDate) { lastDate = dd; html += '<div class="v21-dh">' + esc(dayLabel(p.ts)) + '</div>'; }
        }
        var place = p.place ? shortPlace(p.place) : (Date.now() - p.ts < 30 * 60000 ? '주소 확인 중' : '주소 미확인');
        html += '<button type="button" class="v21-row' + (p.live ? ' live' : '') + '" data-mid="' + esc(g.id) + '" data-i="' + i + '">' +
          '<span class="v21-num" style="background:' + (p.live ? '#8C8178' : g.color) + '">' + (p.live ? '●' : (i + 1)) + '</span>' +
          '<span class="v21-time">' + esc(p.time) + '</span>' +
          '<span class="v21-place">' + esc(place) + '</span>' +
          (p.live ? '<span class="v21-badge">지금</span>' : '') +
          '</button>';
      });
    });
    if (box.__sig !== html) { box.__sig = html; box.innerHTML = html; }
  }
  function render(force) {
    var card = $('v21LocCard');
    if (!card || !F || !d() || !me()) return;
    GROUPS = computeGroups();
    var sig = st.who + '|' + st.range + '|' + GROUPS.map(function (g) {
      return g.id + ':' + g.pts.length + ':' + (g.pts.length ? g.pts[g.pts.length - 1].ts : 0) + ':' + (g.last ? g.last.ts : 0);
    }).join(',') + '|' + card.classList.contains('open');
    if (!force && sig === card.__sig) return;
    card.__sig = sig;
    paintWho();
    paintRange();
    paintSub();
    paintTimeline();
    if (st.open) setTimeout(function () { paintMap(null); }, 40);
  }
  function setOpen(on) {
    st.open = !!on;
    try { localStorage.setItem(LS_OPEN, st.open ? '1' : '0'); } catch (e) {}
    var card = $('v21LocCard');
    if (card) card.classList.toggle('open', st.open);
    var btn = $('v21Expand');
    if (btn) btn.textContent = st.open ? '🗺️ 지도 접기' : '🗺️ 지도로 보기';
    if (st.open) {
      mp.c = null; mp.pop = null;
      setTimeout(function () { paintMap('fit'); }, 60);
    }
  }

  /* ---------------------------------------------------------------- 5. 카드 만들기 */
  function build() {
    var home = $('view-home');
    if (!home || $('v21LocCard')) return;
    var card = document.createElement('div');
    card.className = 'card v21-card';
    card.id = 'v21LocCard';
    card.innerHTML =
      '<div class="card-head"><h2>📍 아이들 위치·동선</h2><span class="sub" id="v21Sub">오늘 · 0곳</span></div>' +
      '<div class="v21-who" id="v21Who"></div>' +
      '<div class="v21-range" id="v21Range">' +
      '<button type="button" data-r="today" class="on">오늘</button>' +
      '<button type="button" data-r="1">어제</button>' +
      '<button type="button" data-r="3">최근 3일</button>' +
      '</div>' +
      '<div class="v21-mapbox">' +
      '<div class="v21-map" id="v21Map">' +
      '<div class="v21-inner" id="v21Inner"></div>' +
      '<div class="v21-pop" id="v21Pop" style="display:none"></div>' +
      '<div class="v21-ctr">' +
      '<button type="button" data-z="1" aria-label="확대">＋</button>' +
      '<button type="button" data-z="-1" aria-label="축소">－</button>' +
      '<button type="button" data-z="0" aria-label="전체 보기" class="fit">⤢</button>' +
      '</div>' +
      '<div class="v21-attr">© OpenStreetMap</div>' +
      '<div class="v21-msg" id="v21MapMsg" style="display:none"></div>' +
      '</div>' +
      '<button type="button" class="v21-expand" id="v21Expand">🗺️ 지도로 보기</button>' +
      '</div>' +
      '<div class="v21-tl" id="v21Tl"></div>' +
      '<div class="hint">아이가 가족포털 앱을 열어 둔 동안의 위치를 모아, 움직인 곳만 시간순으로 남겨요(같은 자리 150m 이내는 한 번만 · 최근 7일). 위치는 우리 가족만 볼 수 있어요.</div>';
    var ref = $('v10LocCard');
    if (ref && ref.parentNode === home) home.insertBefore(card, ref.nextSibling);
    else home.appendChild(card);
    wire(card);
    var open = false;
    try { open = localStorage.getItem(LS_OPEN) === '1'; } catch (e) { open = false; }
    st.open = open;
    card.classList.toggle('open', open);
    var btn = $('v21Expand');
    if (btn) btn.textContent = open ? '🗺️ 지도 접기' : '🗺️ 지도로 보기';
  }
  function wire(card) {
    card.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var wb = t.closest('[data-who]');
      if (wb) { st.who = wb.getAttribute('data-who'); mp.c = null; mp.pop = null; render(true); return; }
      var rb = t.closest('[data-r]');
      if (rb) { st.range = rb.getAttribute('data-r'); mp.c = null; mp.pop = null; render(true); return; }
      if (t.closest('#v21Expand')) { setOpen(!st.open); render(true); return; }
      var row = t.closest('.v21-row');
      if (row) {
        var mid = row.getAttribute('data-mid'), i = Number(row.getAttribute('data-i'));
        var g = null;
        GROUPS.forEach(function (x) { if (x.id === mid) g = x; });
        if (!g || !g.pts[i]) return;
        if (!st.open) setOpen(true);
        setTimeout(function () { centerOn(mid, i + 1); }, 70);
        return;
      }
    });
    wireMap();
  }
  function style() {
    if ($('v21style')) return;
    var s = document.createElement('style');
    s.id = 'v21style';
    s.textContent = [
      '#v21LocCard .card-head{margin-bottom:10px}',
      '.v21-who{display:flex;gap:6px;overflow-x:auto;padding:0 0 4px;margin-bottom:8px;-webkit-overflow-scrolling:touch}',
      '.v21-who button{flex:0 0 auto;display:flex;align-items:center;gap:5px;padding:7px 12px;border-radius:20px;background:#F4F8F6;border:1px solid #E6EFEA;font-size:12px;font-weight:800;color:#4A4138;letter-spacing:-.02em}',
      '.v21-who button i{width:7px;height:7px;border-radius:50%;display:inline-block}',
      '.v21-who button.on{background:#0E6E51;border-color:#0E6E51;color:#fff}',
      '.v21-range{display:flex;gap:4px;padding:3px;background:#F3ECE2;border-radius:12px;margin-bottom:11px}',
      '.v21-range button{flex:1;padding:7px 4px;border-radius:9px;font-size:11.5px;font-weight:800;color:#8C8178;letter-spacing:-.02em}',
      '.v21-range button.on{background:#fff;color:#0A5540;box-shadow:0 2px 8px -4px rgba(60,44,28,.3)}',
      '.v21-mapbox{position:relative}',
      '#v21LocCard:not(.open) .v21-map{display:none}',
      '.v21-map.is-empty{height:100px}',
      '.v21-map.is-empty .v21-ctr,.v21-map.is-empty .v21-attr{display:none}',
      '.v21-map{position:relative;height:232px;border-radius:16px;overflow:hidden;background:#EDF2F1;border:1px solid #E3EBE7;margin-bottom:9px;touch-action:pan-y}',
      '#v21LocCard.open .v21-expand{margin-bottom:10px}',
      '.v21-inner{position:absolute;left:0;top:0;width:100%;height:100%;will-change:transform}',
      '.v21-tile{position:absolute;width:256px;height:256px;max-width:none;display:block;pointer-events:none;user-select:none;-webkit-user-drag:none}',
      '.v21-svg{position:absolute;left:0;top:0;pointer-events:none}',
      '.v21-pin{position:absolute;transform:translate(-50%,-50%);width:26px;height:26px;border-radius:50%;background:var(--c);color:#fff;font-size:11.5px;font-weight:900;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 3px 10px -2px rgba(20,30,40,.5);padding:0;line-height:1;z-index:3}',
      '.v21-pin span{font-size:11.5px;font-weight:900;letter-spacing:0}',
      '.v21-pin.last{background:#9AA4AF;transform:translate(-50%,-50%) scale(.78);opacity:.9}',
      '.v21-pin.live{background:#8C8178}',
      '.v21-pop{position:absolute;z-index:6;min-width:104px;max-width:190px;background:#fff;border:1px solid #E2E8E4;border-radius:12px;padding:8px 11px;font-size:11.5px;line-height:1.5;color:#211B16;box-shadow:0 10px 26px -12px rgba(20,30,40,.45);font-weight:700}',
      '.v21-pop .v21-pop-pl{font-weight:800;font-size:12.5px;letter-spacing:-.02em}',
      '.v21-pop:after{content:"";position:absolute;left:50%;bottom:-6px;width:10px;height:10px;background:#fff;border-right:1px solid #E2E8E4;border-bottom:1px solid #E2E8E4;transform:translateX(-50%) rotate(45deg)}',
      '.v21-ctr{position:absolute;right:8px;top:8px;display:flex;flex-direction:column;gap:5px;z-index:5}',
      '.v21-ctr button{width:31px;height:31px;border-radius:10px;background:rgba(255,255,255,.96);border:1px solid #E2E8E4;font-size:15px;font-weight:800;color:#4A4138;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px -4px rgba(20,30,40,.4);padding:0}',
      '.v21-ctr button.fit{font-size:13px}',
      '.v21-attr{position:absolute;left:6px;bottom:4px;font-size:8.5px;color:#7C8A85;background:rgba(255,255,255,.76);padding:1px 5px;border-radius:6px;z-index:4}',
      '.v21-msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;font-size:12px;font-weight:700;color:#7C8A85;padding:20px;line-height:1.6;z-index:2;background:rgba(247,250,248,.86)}',
      '.v21-expand{width:100%;padding:9px;font-size:12px;font-weight:800;color:#0A5540;background:#F1F8F4;border:1px solid #DCEBE2;border-radius:12px;letter-spacing:-.02em}',
      '.v21-expand:active{background:#E7F3EC}',
      '.v21-tl{display:flex;flex-direction:column;gap:0;margin-top:2px}',
      '.v21-tg{display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:800;color:#211B16;padding:9px 2px 6px;letter-spacing:-.02em}',
      '.v21-tg i{width:8px;height:8px;border-radius:50%;display:inline-block}',
      '.v21-tg em{margin-left:auto;font-style:normal;font-size:10.5px;font-weight:700;color:#8C8178}',
      '.v21-dh{font-size:10.5px;font-weight:800;color:#8C8178;padding:7px 2px 3px}',
      '.v21-row{display:flex;align-items:center;gap:8px;width:100%;text-align:left;padding:8px 2px;border-bottom:1px dashed #F0E7DA;background:none}',
      '.v21-row:active{background:#F7FBF9}',
      '.v21-num{flex:0 0 auto;width:20px;height:20px;border-radius:50%;color:#fff;font-size:10.5px;font-weight:900;display:flex;align-items:center;justify-content:center;letter-spacing:0}',
      '.v21-time{flex:0 0 auto;font-size:12.5px;font-weight:800;color:#211B16;font-variant-numeric:tabular-nums;letter-spacing:-.02em}',
      '.v21-place{flex:1;min-width:0;font-size:12.5px;color:#4A4138;font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.v21-badge{flex:0 0 auto;font-size:9.5px;font-weight:800;padding:2px 7px;border-radius:20px;background:#EAF6F0;color:#0A7D56}',
      '.v21-badge.gray{background:#F1EFEC;color:#7C7368}',
      '.v21-empty{font-size:11.5px;color:#8C8178;line-height:1.6;padding:9px 11px;background:#FAF7F2;border:1px dashed #EAE0D2;border-radius:12px;margin-bottom:6px}',
      '@media (max-width:400px){.v21-map{height:206px}.v21-time{font-size:12px}.v21-place{font-size:12px}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  /* ---------------------------------------------------------------- 6. 시작 */
  function mount(FAM) {
    if (ON) return;
    F = FAM; ON = true;
    style();
    build();
    render(true);
  }
  setInterval(function () {
    if (!ON && global.FAM && global.FAM.doc && global.FAM.doc() && global.FAM.me && global.FAM.me()) {
      try { mount(global.FAM); } catch (e) { console.warn('v21 mount', e); }
    }
  }, 1200);

  var prevRender = global.__FAM_RENDER;
  global.__FAM_RENDER = function () {
    if (prevRender) { try { prevRender(); } catch (e) {} }
    try { if (ON) { build(); render(false); } } catch (e) { console.warn('V21 render', e); }
  };
  var prevView = global.__FAM_VIEW;
  global.__FAM_VIEW = function (v) {
    if (prevView) { try { prevView(v); } catch (e) {} }
    if (v === 'home') { try { render(false); if (st.open) setTimeout(function () { paintMap(null); }, 90); } catch (e) {} }
  };

  var rzTimer = null;
  global.addEventListener('resize', function () {
    if (!ON || !st.open) return;
    if (rzTimer) clearTimeout(rzTimer);
    rzTimer = setTimeout(function () { try { paintMap(true); } catch (e) {} }, 220);
  });

  /* 본체(index.html)가 위치를 올릴 때 부르는 다리 */
  global.FAMROUTE = global.FAMROUTE || {};
  global.FAMROUTE.record = record;
  global.FAMROUTE.setPlace = setPlace;
  global.FAMROUTE.history = function (mid) { return hist(mid); };
  global.FAMROUTE.points = series;
  global.FAMROUTE.open = function () { try { if (!st.open) setOpen(true); var c = $('v21LocCard'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {} };
})(window);
