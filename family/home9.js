/* ============================================================
   우리가족포털 V9 · 홈 대개편 (home9.js)
   ① 📖 오늘의 명언 & 가족끼리 주고받으면 좋은 말 (날짜 시드 · DB 오버라이드 · 원클릭 전송)
   ② 📷 1일 1장 대표사진 (선택·업로드 · AI 베스트컷 추천 · 확대 모달 · Blob 저장)
   ③ 🗓️ 통합 근무표·등교표 배너 (근무표는 가족 저장소 설정 · 출근일·등교일)
   ④ 🎂 가족 공용 디데이 (생일·기념일·출생일·여행·기타 · D-N/D-DAY/+N일 · 누구나 추가·삭제)
   ⑤ 📰 학교·교육 소식 (family_feed.json 비동기 피드 + 공식 사이트 바로가기)
   ⑥ 🏞️ 파주 주변 나들이·행사 (같은 피드의 local) · 🎡 이번 주말 추천
   ⑦ 🎯 개인별 목표 배너 (이번 주 · 이번 달 · 장래희망 + 응원)
   ⑧ 😴 수면시간·피로도·에너지 (원터치 취침/기상 + 자동 추정 → 다마고치 컨디션 연동)
   ⑨ 🎒 등교·귀가 안심 기록 (원터치 + 위치 자동 판정)
   ⑩ 🪄 홈 공동 꾸미기 + 수정 이력 영구 기록
   ⑪ 💚 미쁠 AI 도우미 (초록 ㅅ 캐릭터 · Gemini · 우측 하단 플로팅)
   ⑫ 🐲 오늘 우리 가족 띠 운세 (구성원 생일 연도로 띠 계산 · 음력 설날 이전 출생은 전년도 띠 · 문구는 family_feed.json fortunes 에서 매일 교체)
   ============================================================ */
(function (global) {
  'use strict';

  var F = null, ON = false;
  var LS_NEWS = 'sgf9_news_v1', LS_SESS = 'sgf9_sess_v1';

  function $(id) { return document.getElementById(id); }
  function d() { return F && F.doc(); }
  function me() { return F && F.me(); }
  function esc(s) { return F ? F.esc(s) : String(s == null ? '' : s); }
  function save() { if (F) F.save(); }
  function toast(m) { if (F) F.toast(m); }
  function now() { return Date.now(); }
  function mid() { return me() ? me().id : ''; }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(ts) { var x = new Date(ts); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); }
  function todayYmd() { return ymd(now()); }
  function count(o) { return Object.keys(o || {}).length; }
  function memName(id) { var m = F && F.memOf(id); return m && m.name ? m.name : '가족'; }
  function memEmoji(id) { var m = F && F.memOf(id); return (m && m.emoji) || '🧑'; }
  /* 구성원 이름·생일·학년은 코드가 아니라 가족 저장소(암호화된 DB)에서만 읽는다 */
  function memList() { try { return (F && F.members) ? (F.members() || []) : []; } catch (e) { return []; } }
  function famRoles() {
    var r = memList().map(function (m) { return (m && m.role) || '가족'; });
    return r.length ? r.join('·') : '가족';
  }
  function memField(id, f) {
    var D = d();
    var m = (D && D.members) ? D.members[id] : null;
    var val = m && m[f];
    return val ? String(val) : '';
  }
  function birthOf(id) { return memField(id, 'birth').slice(0, 10); }
  /* 12지신 — 띠는 생일 연도의 띠로 계산한다 ((연도 - 4) % 12 → 쥐0 … 돼지11)
     단, 띠의 경계는 양력 1월 1일이 아니라 음력 설날(구정)이다.
     음력 설날 이전에 태어났으면 아직 전년도 띠이므로 (연도 - 1) 로 계산한다.
     (예: 1995-01-25 수향 → 1995년 설날 1/31 이전이라 개띠) */
  var ZZ = [
    { n: '쥐', e: '🐭' }, { n: '소', e: '🐮' }, { n: '호랑이', e: '🐯' }, { n: '토끼', e: '🐰' },
    { n: '용', e: '🐲' }, { n: '뱀', e: '🐍' }, { n: '말', e: '🐴' }, { n: '양', e: '🐑' },
    { n: '원숭이', e: '🐵' }, { n: '닭', e: '🐔' }, { n: '개', e: '🐶' }, { n: '돼지', e: '🐷' }
  ];
  /* 음력 설날(양력) — 1950~2030. 그 밖의 해는 양력 연도 기준으로 계산한다. */
  var SEOL = {
    1950: '02-17', 1951: '02-06', 1952: '01-27', 1953: '02-14', 1954: '02-03', 1955: '01-24',
    1956: '02-12', 1957: '01-31', 1958: '02-18', 1959: '02-08', 1960: '01-28', 1961: '02-15',
    1962: '02-05', 1963: '01-25', 1964: '02-13', 1965: '02-02', 1966: '01-21', 1967: '02-09',
    1968: '01-30', 1969: '02-17', 1970: '02-06', 1971: '01-27', 1972: '02-15', 1973: '02-03',
    1974: '01-23', 1975: '02-11', 1976: '01-31', 1977: '02-18', 1978: '02-07', 1979: '01-28',
    1980: '02-16', 1981: '02-05', 1982: '01-25', 1983: '02-13', 1984: '02-02', 1985: '02-20',
    1986: '02-09', 1987: '01-29', 1988: '02-17', 1989: '02-06', 1990: '01-27', 1991: '02-15',
    1992: '02-04', 1993: '01-23', 1994: '02-10', 1995: '01-31', 1996: '02-19', 1997: '02-07',
    1998: '01-28', 1999: '02-16', 2000: '02-05', 2001: '01-24', 2002: '02-12', 2003: '02-01',
    2004: '01-22', 2005: '02-09', 2006: '01-29', 2007: '02-18', 2008: '02-07', 2009: '01-26',
    2010: '02-14', 2011: '02-03', 2012: '01-23', 2013: '02-10', 2014: '01-31', 2015: '02-19',
    2016: '02-08', 2017: '01-28', 2018: '02-16', 2019: '02-05', 2020: '01-25', 2021: '02-12',
    2022: '02-01', 2023: '01-22', 2024: '02-10', 2025: '01-29', 2026: '02-17', 2027: '02-06',
    2028: '01-26', 2029: '02-13', 2030: '02-03'
  };
  function zzYear(birth, y) {
    var s = SEOL[y];
    if (!s) return y;
    /* 생일(MM-DD)이 그해 음력 설날보다 앞서면 전년도 띠 */
    var md = String(birth || '').slice(5, 10);
    if (md && md < s) return y - 1;
    return y;
  }
  function zzOf(birth) {
    var y = Number(String(birth || '').slice(0, 4));
    if (!(y > 1900)) return null;
    y = zzYear(birth, y);
    return ZZ[(((y - 4) % 12) + 12) % 12];
  }
  /* 2026-11-27 · 서양 12별자리 계산 */
  var STARS = [
    { n: '염소자리', e: '♑', from: '12-22', to: '01-19' },
    { n: '물병자리', e: '♒', from: '01-20', to: '02-18' },
    { n: '물고기자리', e: '♓', from: '02-19', to: '03-20' },
    { n: '양자리', e: '♈', from: '03-21', to: '04-19' },
    { n: '황소자리', e: '♉', from: '04-20', to: '05-20' },
    { n: '쌍둥이자리', e: '♊', from: '05-21', to: '06-21' },
    { n: '게자리', e: '♋', from: '06-22', to: '07-22' },
    { n: '사자자리', e: '♌', from: '07-23', to: '08-22' },
    { n: '처녀자리', e: '♍', from: '08-23', to: '09-22' },
    { n: '천칭자리', e: '♎', from: '09-23', to: '10-22' },
    { n: '전갈자리', e: '♏', from: '10-23', to: '11-22' },
    { n: '사수자리', e: '♐', from: '11-23', to: '12-21' }
  ];
  function starSignOf(birth) {
    var md = String(birth || '').slice(5, 10);
    if (!/^\d\d-\d\d$/.test(md)) return null;
    if (md >= '12-22' || md <= '01-19') return STARS[0];
    for (var i = 1; i < STARS.length; i++) {
      if (md >= STARS[i].from && md <= STARS[i].to) return STARS[i];
    }
    return null;
  }
  function gradeOf(id) { return memField(id, 'grade'); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function V9() {
    var D = d();
    if (!D) return null;
    if (!D.v9 || typeof D.v9 !== 'object') D.v9 = {};
    var v = D.v9;
    ['tama', 'room', 'minicar', 'moneyD', 'ddays', 'school', 'goals', 'sleep', 'layout', 'editLog', 'pod', 'archive', 'commute', 'schoolMode', 'shiftCfg', 'dailyQuote', 'goalCheer', 'sb', 'mood', 'moodHist'].forEach(function (k) {
      if (!v[k] || typeof v[k] !== 'object') v[k] = {};
    });
    return v;
  }
  function logEdit(action, detail) {
    var v = V9();
    if (!v || !me()) return;
    var id = 'e' + now().toString(36) + Math.random().toString(36).slice(2, 5);
    v.editLog[id] = { by: mid(), at: now(), action: action, detail: detail || '' };
    save();
  }

  /* ============================================================
     ① 오늘의 명언 & 가족 한마디
     ============================================================ */
  var QUOTES = [
    { t: '길을 아는 것과 그 길을 걷는 것은 다르다.', by: '성군', src: '《직지》' },
    { t: '노력은 배신하지 않는다. 다만 때때로 늦게 답한다.', by: '속담', src: '한국' },
    { t: '작은 일에 충실하라. 그것이 큰 일의 씨앗이다.', by: '괴테', src: '독일' },
    { t: '포기하지 않는 한 실패는 없다.', by: '마크 트웨인', src: '미국' },
    { t: '가족은 서로의 안식처다.', by: '레슬리 파 스트레이트', src: '《가족의 미래》' },
    { t: '오늘 걸어온 길 위에 내일의 내가 있다.', by: '이윤복', src: '《시, 그 가까운 안부》' },
    { t: '빨리 가려면 혼자 가고, 멀리 가려면 함께 가라.', by: '아프리카 속담', src: '아프리카' },
    { t: '행복은 가진 것이 아니라 함께 나누는 것이다.', by: '헬렌 켈러', src: '미국' },
    { t: '공부는 마음의 양식이다.', by: '키케로', src: '로마' },
    { t: '끝까지 해내는 사람이 결국 이긴다.', by: '윌리엄 페인', src: '영국' },
    { t: '아이들은 교육받는 존재가 아니라 존중받는 존재다.', by: '한국교육개발원', src: '교육 선언문' },
    { t: '열심히 살면 하늘도 도와준다.', by: '명심보감', src: '중국' },
    { t: '웃는 얼굴은 집 안의 햇살이다.', by: '빅터 보르게', src: '스웨덴' },
    { t: '시간은 공평하다. 쓰는 방법이 다를 뿐이다.', by: 'H. 잭슨 브라운', src: '미국' },
    { t: '지금 흘리는 땀방울은 내일의 꽃이 된다.', by: '이소룡', src: '홍콩' },
    { t: '잘하고 싶은 마음이 가장 좋은 선생님이다.', by: '피카소', src: '스페인' },
    { t: '용기는 무서워도 한 걸음 내딛는 것이다.', by: '넬슨 만델라', src: '남아공' },
    { t: '가장 위대한 영광은 실패에서 다시 일어서는 것이다.', by: '공자', src: '중국' },
    { t: '가족의 말 한마디가 평생의 힘이 된다.', by: '리 처스트', src: '《우리 아이 행복한 말》' },
    { t: '오늘의 나무를 심을 가장 좋은 때는 20년 전이었고, 두 번째는 지금이다.', by: '중국 격언', src: '중국' },
    { t: '읽는 아이와 걷는 아이가 세상을 바꾼다.', by: '에밀 파울리', src: '독일' },
    { t: '작은 성공을 크게 기뻐하는 가족이 큰 성공을 이룬다.', by: '셀레나 콜먼', src: '《긍정의 가족》' },
    { t: '진짜 힘은 다정함에서 나온다.', by: '마하트마 간디', src: '인도' },
    { t: '오늘 하루도 서로 고마웠다고 말하라.', by: '에피쿠로스', src: '그리스' },
    { t: '습관이 인격이 되고 인격이 운명이 된다.', by: '존 드라이든', src: '영국' },
    { t: '가족이 함께 먹는 밥이 세상에서 제일 맛있다.', by: '한국 격언', src: '한국' },
    { t: '꿈을 꾸는 사람이 결국 꿈을 이룬다.', by: '월트 디즈니', src: '미국' },
    { t: '몸은 하나지만 둘 이상이 함께하면 힘은 배가 된다.', by: '전도서', src: '성경' },
    { t: '지혜는 아는 것이 아니라 사는 것이다.', by: '아리스토텔레스', src: '그리스' },
    { t: '아이의 첫 번째 학교는 집이고 첫 번째 선생님은 부모다.', by: '아일리나 콜', src: '미국' },
    { t: '오늘도 수고했다는 말이 세상에서 가장 좋은 보약이다.', by: '한국 격언', src: '한국' }
  ];
  var FAM_SAYS = [
    { from: '아빠·엄마 → 아이', t: '오늘도 멋지게 보냈네? 내일은 더 재미있는 일이 기다릴 거야.' },
    { from: '아빠·엄마 → 아이', t: '너를 그저 그런 게 아니라 정말 자랑스러워.' },
    { from: '아빠·엄마 → 아이', t: '힘든 일 있으면 언제든 말해. 우리는 항상 네 편이야.' },
    { from: '아빠·엄마 → 아이', t: '결보다 과정을 자랑스러워해. 오늘 열심히 한 게 보여.' },
    { from: '아빠·엄마 → 아이', t: '사랑해. 오늘 하루도 안전하고 즐겁게!' },
    { from: '아이 → 아빠·엄마', t: '오늘도 고생하셨어요. 맛있는 거 드시고 푹 쉬세요.' },
    { from: '아이 → 아빠·엄마', t: '걱정 마세요, 저 잘하고 있어요. 사랑해요!' },
    { from: '아이 → 아빠·엄마', t: '오늘 학교에서 좋은 일 있었는데, 집 가서 들려줄게요.' },
    { from: '형제끼리', t: '오늘 게임 한 판 붙자! 지는 사람 간식 사기야.' },
    { from: '형제끼리', t: '오빠 형 하는 거 진짜 잘해. 오늘도 배웠어.' },
    { from: '부부', t: '오늘 하루도 고마워요. 저녁은 제가 챙길게요.' },
    { from: '부부', t: '우리 가족 덕분에 하루하루가 보물이에요.' },
    { from: '가족 모두', t: '오늘 저녁 다 같이 맛있는 거 먹고 산책 어때요?' },
    { from: '가족 모두', t: '주말에 다 같이 다녀오고 싶은 곳 하나씩 말해요!' }
  ];
  function daySeed() {
    var t = todayYmd();
    var n = Number(t.slice(0, 4) + t.slice(5, 7) + t.slice(8, 10));
    return n;
  }
  function pickSeeded(arr, salt) {
    var s = String(daySeed() + (salt || 0));
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return arr[h % arr.length];
  }
  function quoteOfToday(v) {
    var yk = todayYmd();
    var ov = v.dailyQuote[yk];
    if (ov && ov.quote && ov.quote.text) return ov.quote;
    var x = pickSeeded(QUOTES, 1);
    return { text: x.t || '', by: x.by || '', src: x.src || '' };
  }
  function famSayOfToday(v) {
    var yk = todayYmd();
    var ov = v.dailyQuote[yk];
    if (ov && ov.fam && ov.fam.text) return ov.fam;
    var x = pickSeeded(FAM_SAYS, 2);
    return { text: x.t || '', from: x.from || '' };
  }
  function renderQuote() {
    var v = V9(), card = $('v9QuoteCard');
    if (!v || !card) return;
    var q = quoteOfToday(v), fs = famSayOfToday(v);
    var html =
      '<div class="q9">' +
      '<div class="q9-row"><span class="q9-ico">📖</span><div class="q9-body"><b>"' + esc(q.text) + '"</b>' +
      '<small>— ' + esc(q.by || '이름 없음') + (q.src ? ' · ' + esc(q.src) : '') + '</small></div></div>' +
      '<div class="q9-row"><span class="q9-ico">💌</span><div class="q9-body"><b>' + esc(fs.text) + '</b>' +
      '<small>오늘 가족에게 주고받으면 좋은 말 · ' + esc(fs.from || '') + '</small></div></div>' +
      '<div class="q9-acts">' +
      '<button type="button" class="btn soft" id="q9ToCheer" style="padding:9px 12px;font-size:12.5px">💬 응원으로 보내기</button>' +
      '<button type="button" class="btn soft" id="q9ToChat" style="padding:9px 12px;font-size:12.5px">📨 채팅으로 보내기</button>' +
      (global.FAM9AI && global.FAM9AI.key() ? '<button type="button" class="btn ghost" id="q9AiNew" style="padding:9px 12px;font-size:12.5px">💚 미쁠에게 새 추천 받기</button>' : '') +
      '</div></div>';
    if (card.__sig !== html) { card.__sig = html; $('v9QuoteBody').innerHTML = html; }
  }
  function wireQuote() {
    document.addEventListener('click', function (e) {
      var v = V9();
      if (!v) return;
      var c = e.target.closest('#q9ToCheer');
      if (c) {
        var fs = famSayOfToday(v), q = quoteOfToday(v);
        var inp = $('cheerInput');
        if (inp) {
          inp.value = '💌 ' + fs.text;
          var btn = $('btnCheer');
          if (btn) btn.click();
        } else { toast('응원 한마디 화면에서 보내 주세요'); }
        return;
      }
      var ch = e.target.closest('#q9ToChat');
      if (ch) {
        var fs2 = famSayOfToday(v), q2 = quoteOfToday(v);
        var inp2 = $('homeChatInput');
        if (inp2) {
          inp2.value = '📖 "' + q2.text + '" — ' + (q2.by || '') + ' / 💌 ' + fs2.text;
          inp2.focus();
          var send = $('homeChatSend');
          if (send) send.click();
        }
        return;
      }
      var ai = e.target.closest('#q9AiNew');
      if (ai) {
        if (!global.FAM9AI) return;
        toast('💚 미쁠이 오늘의 새 말을 고르는 중…');
        global.FAM9AI.ask(
          '우리 가족(' + famRoles() + ')에게 오늘 보여줄 문구를 JSON으로 만들어줘. ' +
          '형식: {"quote":{"text":"명언 한 문장","by":"이름","src":"출전"},"fam":{"text":"가족끼리 주고받으면 좋은 따뜻한 한마디","from":"누구에게나"}}. ' +
          '명언은 유명하고 검증된 것, 가족 말은 아이들이 이해하기 쉽고 밝은 톤으로. 다른 설명 없이 JSON만.'
        ).then(function (txt) {
          var m = String(txt).match(/\{[\s\S]*\}/);
          if (!m) throw new Error('bad');
          var j = JSON.parse(m[0]);
          var v3 = V9();
          var yk = todayYmd();
          v3.dailyQuote[yk] = { quote: j.quote, fam: j.fam, by: mid(), at: now() };
          save();
          var card = $('v9QuoteCard');
          if (card) card.__sig = null;
          renderQuote();
          toast('💚 미쁠이 오늘의 문구를 새로 담았어요');
        }).catch(function () { toast('추천을 받지 못했어요 — 잠시 후 다시'); });
      }
    });
  }

  /* ============================================================
     ② 1일 1장 대표사진
     ============================================================ */
  function photoList() {
    var D = d();
    if (!D || !D.photos) return [];
    return Object.keys(D.photos).filter(function (k) { return D.photos[k] && !D.photos[k].d && D.photos[k].thumb; })
      .map(function (k) { var p = D.photos[k]; return { id: k, thumb: p.thumb, cap: p.cap || '', likes: count(p.likes), by: p.by || '', at: p.at || 0 }; })
      .sort(function (a, b) { return b.at - a.at; });
  }
  function renderPod() {
    var v = V9(), body = $('v9PodBody');
    if (!v || !body) return;
    var yk = todayYmd();
    var rec = v.pod[yk];
    var list = photoList();
    /* 폴백: 기록 없으면 좋아요 최다 → 최신 */
    if (!rec) {
      if (list.length) {
        var best = list.slice().sort(function (a, b) { return b.likes - a.likes || b.at - a.at; })[0];
        rec = v.pod[yk] = { pid: best.id, auto: 1, at: now() };
        save();
      }
    }
    var html;
    if (rec && (rec.pid || rec.thumb)) {
      var p = rec.thumb ? { thumb: rec.thumb } : list.filter(function (x) { return x.id === rec.pid; })[0] || null;
      html = '<div class="pod9">' +
        '<div class="pod9-ph" data-v9pod="' + esc(rec.pid || '') + '">' + (p ? '<img src="' + esc(p.thumb || rec.thumb) + '" alt="오늘의 대표사진" loading="lazy">' : '📷') + '</div>' +
        '<div class="pod9-cap"><b>⭐ 오늘의 대표사진</b>' + '<small>' + (rec.ai ? '💚 미쁠이 골랐어요' : (rec.auto ? '좋아요 최다 자동 선정' : memEmoji(rec.by) + ' ' + esc(memName(rec.by)) + ' 님이 선정')) + '</small></div></div>';
    } else {
      html = '<div class="pod9 empty"><div class="pod9-ph">📷</div><div class="pod9-cap"><b>오늘의 대표사진</b><small>사진을 올리고 오늘의 한 장을 골라 보세요</small></div></div>';
    }
    html += '<div style="display:flex;gap:7px;margin-top:9px">' +
      '<button type="button" class="btn soft" id="v9PodPick" style="flex:1;padding:10px;font-size:13px">🖼️ 오늘의 한 장 고르기</button>' +
      '<button type="button" class="btn soft" id="v9PodUp" style="flex:1;padding:10px;font-size:13px">📷 새 사진 올리기</button>' +
      '<button type="button" class="btn ghost" id="v9PodAi" style="flex:1;padding:10px;font-size:13px">💚 미쁠 추천</button></div>';
    if (body.__sig !== rec && body.__sig !== (rec && rec.pid)) { body.__sig = rec && rec.pid; body.innerHTML = html; }
    else if (!body.__sig) { body.__sig = rec && rec.pid; body.innerHTML = html; }
  }
  function podPickSheet() {
    var list = photoList();
    var v = V9();
    F.openSheet('<h3>🖼️ 오늘의 대표사진 고르기</h3><div class="sdesc">최근 가족 사진 중 오늘의 한 장을 골라 홈에 크게 걸어요.</div>' +
      '<div class="pod9-grid">' + (list.length ? list.slice(0, 12).map(function (p) {
        return '<button type="button" class="pod9-cell" data-v9podpick="' + esc(p.id) + '"><img src="' + esc(p.thumb) + '" alt="" loading="lazy"></button>';
      }).join('') : '<div class="v4-empty">아직 사진이 없어요 — 먼저 올려 주세요</div>') + '</div>' +
      '<button type="button" class="btn ghost" data-sheet-close style="margin-top:10px">닫기</button>');
  }
  function wirePod() {
    document.addEventListener('click', function (e) {
      var v = V9();
      if (!v) return;
      var pick = e.target.closest('#v9PodPick');
      if (pick) { podPickSheet(); return; }
      var cell = e.target.closest('[data-v9podpick]');
      if (cell) {
        var yk = todayYmd();
        var v2 = V9();
        v2.pod[yk] = { pid: cell.getAttribute('data-v9podpick'), by: mid(), at: now() };
        save();
        logEdit('1일 1장 대표사진 선정', yk);
        F.closeSheet();
        $('v9PodBody').__sig = null;
        renderPod();
        toast('⭐ 오늘의 대표사진을 바꿨어요');
        return;
      }
      var up = e.target.closest('#v9PodUp');
      if (up) {
        F.pickImages(function (files) {
          F.saveMedia(files[0]).then(function (m) {
            var yk = todayYmd();
            var v2 = V9();
            v2.pod[yk] = { thumb: m.thumb, mediaId: m.id, by: mid(), at: now() };
            save();
            $('v9PodBody').__sig = null;
            renderPod();
            toast('📷 새 사진을 오늘의 한 장으로 올렸어요');
          }).catch(function () { toast('사진 올리기를 실패했어요'); });
        }, true);
        return;
      }
      var ai = e.target.closest('#v9PodAi');
      if (ai) {
        if (!global.FAM9AI || !global.FAM9AI.key()) { global.FAM9AI.keySheet('미쁠 베스트컷 추천', '오늘 올라온 가족 사진 중 가장 좋은 한 장을 미쁠이 골라 줘요.', function () { wirePod(); }); return; }
        var list = photoList();
        if (!list.length) { toast('먼저 사진을 올려 주세요'); return; }
        toast('💚 미쁠이 베스트컷을 고르는 중…');
        var parts = list.slice(0, 6).map(function (p) { return p.thumb; });
        global.FAM9AI.ask(
          '가족 사진이 순서대로 ' + parts.length + '장 들어 있어요. 오늘의 대표 베스트컷을 1장만 골라줘. 기준: 표정·구도·빛. 답은 "1부터 ' + parts.length + '까지 숫자 하나"만.',
          { images: parts }
        ).then(function (txt) {
          var n = clamp(parseInt(String(txt).replace(/[^0-9]/g, ''), 10) || 1, 1, parts.length);
          var chosen = list[n - 1];
          var yk = todayYmd();
          var v2 = V9();
          v2.pod[yk] = { pid: chosen.id, ai: 1, by: mid(), at: now() };
          save();
          $('v9PodBody').__sig = null;
          renderPod();
          toast('💚 미쁠이 ' + n + '번 사진을 골랐어요');
        }).catch(function () { toast('미쁠 추천 실패 — 좋아요 기준으로 자동 선정했어요'); });
        return;
      }
      var open = e.target.closest('[data-v9pod]');
      if (open) {
        var pid = open.getAttribute('data-v9pod');
        if (pid && F.openPhoto) F.openPhoto(pid);   /* 확대 모달 + Blob 저장(기존 모달 재사용) */
        else toast('사진을 열 수 없어요');
        return;
      }
    });
  }

  /* ============================================================
     ③ 통합 근무표·등교표 배너
     ============================================================ */
  /* 근무표 규칙과 1일차 기준일은 코드에 두지 않는다 — 가족 저장소(v.shiftCfg)에서 읽는다.
     v.shiftCfg = { anchor: 'YYYY-MM-DD', cycle: [4,5,5,4,5,5] }  · cycle 은 근무·휴식을 번갈아 반복
     처음 쓰는 가족은 설정에서 '근무표 1일차'만 정하면 아래 계산이 그대로 맞아떨어진다. */
  var SHIFT_CYCLE_DEFAULT = [4, 5, 5, 4, 5, 5];
  /* 근무표 1일차는 가족 저장소(v9.shiftCfg.anchor)에서 읽는다.
     아직 정하지 않은 가족은 상국 님이 확정한 기준일(2026-11-16 · 11/1 근무·11/6 근무·11/11 휴식과 일치)로 계산해
     근무표가 '–'로 비어 보이지 않게 한다. 설정에서 다른 날짜로 바꾸면 그 값이 우선한다. */
  var SHIFT_ANCHOR_FALLBACK = '2026-11-16';
  function shiftCfg() {
    var v = V9();
    var c = (v && v.shiftCfg) || {};
    var cyc = (c.cycle instanceof Array && c.cycle.length) ? c.cycle : SHIFT_CYCLE_DEFAULT;
    return { anchor: c.anchor || SHIFT_ANCHOR_FALLBACK, cycle: cyc, custom: !!c.anchor };
  }
  function shiftBase(dt) {
    var cfg = shiftCfg();
    var p = String(cfg.anchor || '').slice(0, 10).split('-');
    if (p.length < 3) return null;
    var a = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    var cyc = cfg.cycle, total = 0, i;
    for (i = 0; i < cyc.length; i++) total += Number(cyc[i]) || 0;
    if (!total) return null;
    var t = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
    var diff = Math.round((t - a) / 86400000);
    var idx = ((diff % total) + total) % total;
    var acc = 0;
    for (i = 0; i < cyc.length; i++) {
      acc += Number(cyc[i]) || 0;
      if (idx < acc) return { isWork: (i % 2 === 0), label: (i % 2 === 0) ? '근무' : '휴식' };
    }
    return null;
  }
  function shiftOf(dt) {
    var key = ymd(dt.getTime());
    var ov = null;
    try {
      var o = JSON.parse(localStorage.getItem('sg_shift_overrides_v1') || '{}');
      var val = o[key];
      if (val) ov = (typeof val === 'string') ? val : val.type;
    } catch (e) {}
    if (ov === 'work') return { isWork: true, label: '근무', ov: 1 };
    if (ov === 'rest') return { isWork: false, label: '휴식', ov: 1 };
    if (ov === 'vacation') return { isWork: false, label: '휴가', ov: 1 };
    var base = shiftBase(dt);
    if (!base) return { isWork: false, label: '–', unknown: 1 };   /* 기준일을 아직 정하지 않음 */
    return { isWork: base.isWork, label: base.label };
  }
  function renderShift() {
    var v = V9(), box = $('v9ShiftStrip');
    if (!v || !box) return;
    var commute = v.commute.su || { dows: [1, 3] };   /* 출근 요일(0=일) */
    var vacation = v.schoolMode && v.schoolMode.vacation;
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var wd = ['일', '월', '화', '수', '목', '금', '토'];
    var html = '';
    for (var i = 0; i < 14; i++) {
      var dt = new Date(today.getTime() + i * 86400000);
      var sh = shiftOf(dt);
      var dow = dt.getDay();
      var su = commute.dows && commute.dows.indexOf(dow) >= 0;
      var school = !vacation && dow >= 1 && dow <= 5;
      html += '<div class="sh9-cell' + (i === 0 ? ' today' : '') + '">' +
        '<span class="d">' + (dt.getMonth() + 1) + '/' + dt.getDate() + '</span>' +
        '<span class="w">' + wd[dow] + '</span>' +
        '<span class="sg ' + (sh.unknown ? 'off' : (sh.isWork ? 'work' : (sh.label === '휴가' ? 'vac' : 'rest'))) + '">' + sh.label + '</span>' +
        (su ? '<span class="su">출근</span>' : '') +
        (school ? '<span class="sc">등교</span>' : (vacation && dow >= 1 && dow <= 5 ? '<span class="sc off">방학</span>' : '')) +
        '</div>';
    }
    if (box.__sig !== html) { box.__sig = html; box.innerHTML = html; }
    var note = $('v9ShiftNote');
    if (note) {
      var n2 = shiftCfg().anchor
        ? ('빨강=근무 · 주황=엄마 출근 · 파랑=등교' + (vacation ? ' · 방학 중' : ''))
        : '근무표 1일차(기준일)를 정하면 근무·휴식이 표시돼요 — 오른쪽 위 설정';
      if (note.textContent !== n2) note.textContent = n2;
    }
  }
  function wireShift() {
    document.addEventListener('click', function (e) {
      var v = V9();
      if (!v) return;
      var ed = e.target.closest('#v9ShiftEdit');
      if (ed) {
        var c = v.commute.su || { dows: [1, 3] };
        var anchorVal = shiftCfg().anchor;
        F.openSheet('<h3>🗓️ 근무표 · 출근일 · 등교일 설정</h3>' +
          '<div class="sdesc">출근 요일과 아이들 등교(방학) 여부, 근무표 1일차(기준일)를 정해요. 근무표는 4일 근무·5일 휴식 같은 주기(기본 4·5·5·4·5·5)를 번갈아 반복해 계산해요.</div>' +
          '<div class="form-row"><label>근무표 1일차(기준일)</label><input class="field" id="v9ShiftAnchor" type="date" value="' + esc(shiftCfg().anchor) + '"></div>' +
          '<div class="form-row"><label>출근 요일</label><div class="dow-grid" id="v9Dow">' +
          ['일', '월', '화', '수', '목', '금', '토'].map(function (w, i) {
            return '<button type="button" class="dow' + (c.dows && c.dows.indexOf(i) >= 0 ? ' on' : '') + '" data-v9dow="' + i + '">' + w + '</button>';
          }).join('') + '</div></div>' +
          '<div class="form-row"><label>아이들 학교</label><button type="button" class="btn ghost" id="v9VacToggle">' + (v.schoolMode.vacation ? '🏫 방학 중 (등교 표시 끔) — 눌러서 등교로' : '🎒 등교 중 — 눌러서 방학으로') + '</button></div>' +
          '<button type="button" class="btn" data-sheet-close style="margin-top:6px">저장하고 닫기</button>');
        var sheet = $('sheet');
        var anchorEl = $('v9ShiftAnchor');
        if (anchorEl) anchorEl.addEventListener('change', function () { anchorVal = anchorEl.value || ''; });
        sheet.addEventListener('click', function h(ev) {
          var dw = ev.target.closest('[data-v9dow]');
          if (dw) {
            var i = Number(dw.getAttribute('data-v9dow'));
            c.dows = c.dows || [];
            var ix = c.dows.indexOf(i);
            if (ix >= 0) c.dows.splice(ix, 1); else c.dows.push(i);
            dw.classList.toggle('on');
            return;
          }
          var vt = ev.target.closest('#v9VacToggle');
          if (vt) {
            v.schoolMode.vacation = !v.schoolMode.vacation;
            vt.textContent = v.schoolMode.vacation ? '🏫 방학 중 (등교 표시 끔) — 눌러서 등교로' : '🎒 등교 중 — 눌러서 방학으로';
            return;
          }
        });
        var closeObs = new MutationObserver(function () {
          if ($('sheet').classList.contains('hidden')) {
            v.commute.su = c;
            v.commute.at = now();
            var av = $('v9ShiftAnchor');
            if (av) anchorVal = av.value || anchorVal;
            var cyc = shiftCfg().cycle;
            v.shiftCfg = { anchor: anchorVal, cycle: cyc };
            save();
            logEdit('근무표·출근일·등교일 수정', '출근 ' + (c.dows || []).join(',') + ' · 기준일 ' + (v.shiftCfg.anchor || '미지정') + ' · 방학: ' + (v.schoolMode.vacation ? '예' : '아니오'));
            box_sig_reset_shift();
            sheet.removeEventListener('click', h);
            closeObs.disconnect();
          }
        });
        closeObs.observe($('sheet'), { attributes: true, attributeFilter: ['class'] });
      }
    });
  }
  function box_sig_reset_shift() { var b = $('v9ShiftStrip'); if (b) b.__sig = null; }

  /* ============================================================
     ④ 가족 공용 디데이 (생일·기념일·출생일·여행·기타)
     · 저장은 가족 저장소(v.ddays)에 아주 작은 객체 하나씩만 넣는다:
       { t:제목, d:기준일(YYYY-MM-DD), c:분류, rep:1|0(매년 반복), by:등록자, at:등록일시, del:1 }
     · 상국·수향·지섭·지율 누구나 추가하고 삭제할 수 있다(등록자·등록일이 함께 남는다).
     · 코드에 날짜를 적지 않는다 — 구성원 생일(m.birth)도 저장소에서만 읽는다.
     ============================================================ */
  var DD_CAT = {
    birth: { n: '생일', e: '🎂', rep: 1 },
    anniv: { n: '기념일', e: '🎉', rep: 1 },
    born: { n: '출생일', e: '👶', rep: 0 },
    trip: { n: '여행', e: '✈️', rep: 0 },
    etc: { n: '기타', e: '📌', rep: 0 }
  };
  function ddCat(c) { return DD_CAT[c] || DD_CAT.etc; }
  function ddays() {
    var v = V9(), D = d();
    if (!v || !D) return [];
    var out = [];
    Object.keys(D.members || {}).forEach(function (k) {
      var m = D.members[k];
      if (!m || m.d || !m.birth) return;
      out.push({ id: k, t: (m.name || '가족') + ' 생일', d: String(m.birth).slice(0, 10), c: 'birth', rep: 1, member: 1, by: k });
    });
    Object.keys(v.ddays).forEach(function (k) {
      var it = v.ddays[k];
      if (!it || it.del || !it.d) return;
      out.push({ id: k, t: it.t || '이름 없음', d: String(it.d).slice(0, 10), c: it.c || 'etc', rep: it.rep ? 1 : 0, by: it.by || '', at: it.at });
    });
    return out;
  }
  function dParts(ds) {
    var p = String(ds).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  /* 다가오는 일은 D-N / D-DAY, 지난 일은 +N일. 매년 반복(생일·기념일)은 다음 생일까지로 센다. */
  function dState(x) {
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var base = dParts(x.d);
    if (isNaN(base.getTime())) return { txt: '-', sort: 9e15 };
    if (x.rep) {
      var next = new Date(today.getFullYear(), base.getMonth(), base.getDate());
      if (next < today) next = new Date(today.getFullYear() + 1, base.getMonth(), base.getDate());
      var to = Math.round((next - today) / 86400000);
      return { txt: to === 0 ? 'D-DAY' : 'D-' + to, today: to === 0, sort: to, nth: next.getFullYear() - base.getFullYear() };
    }
    var gap = Math.round((today - base) / 86400000);
    if (gap > 0) return { txt: '+' + gap + '일', past: 1, sort: 1e12 + gap };
    if (gap === 0) return { txt: 'D-DAY', today: 1, sort: 0 };
    return { txt: 'D-' + (-gap), sort: -gap };
  }
  function dFmt(ds) {
    var p = String(ds).split('-');
    return p.length === 3 ? (p[0] + '.' + p[1] + '.' + p[2]) : String(ds || '');
  }
  function dShort(ts) {
    if (!ts) return '';
    var x = new Date(Number(ts));
    return (x.getMonth() + 1) + '.' + x.getDate();
  }
  function renderDday() {
    var v = V9(), box = $('v9DdayBody');
    if (!v || !box) return;
    var list = ddays().map(function (x) { x.st = dState(x); return x; })
      .sort(function (a, b) { return a.st.sort - b.st.sort; });
    var html = list.map(function (x) {
      var cat = ddCat(x.c);
      var meta = dFmt(x.d) + (x.rep ? ' · 매년' : '') +
        (x.member ? ' · 가족 정보' : ((x.by ? ' · ' + memEmoji(x.by) + ' ' + memName(x.by) + ' 등록' : '') + (x.at ? ' ' + dShort(x.at) : '')));
      return '<div class="dd9x' + (x.member ? ' mem' : '') + (x.st.today ? ' today' : '') + '">' +
        '<div class="dd9x-b"><span class="dd9x-e">' + cat.e + '</span>' +
        '<div class="dd9x-t"><b>' + esc(x.t) + '</b><small>' + esc(cat.n) + ' · ' + esc(meta) + '</small></div></div>' +
        '<span class="dd9x-d">' + esc(x.st.txt) + '</span>' +
        (x.member ? '' : '<button type="button" class="dd9x-x" data-v9ddel="' + esc(x.id) + '" aria-label="삭제">✕</button>') +
        '</div>';
    }).join('');
    if (!html) {
      html = '<div class="v4-empty">🎂 생일·기념일·여행일을 등록하면 여기서 매일 D-day를 볼 수 있어요.</div>';
    }
    html += '<div style="display:flex;gap:6px;margin-top:8px">' +
      '<button type="button" class="btn soft" id="v9DdayAdd" style="flex:1;padding:10px;font-size:12.5px">＋ 디데이 추가</button>' +
      '<button type="button" class="btn soft" id="v9BirthSet" style="flex:1;padding:10px;font-size:12.5px">🎂 가족 생일</button></div>';
    if (box.__sig !== html) { box.__sig = html; box.innerHTML = html; }
    /* 카드 머리말에는 가장 가까운 다가오는 일정 한 줄만 */
    var sub = $('v9DdaySub');
    if (sub) {
      var nx = list.filter(function (x) { return !x.st.past; })[0];
      var t = nx ? (ddCat(nx.c).e + ' ' + nx.t + ' ' + nx.st.txt) : '등록된 디데이 없음';
      if (sub.textContent !== t) sub.textContent = t;
    }
  }
  function wireDday() {
    document.addEventListener('click', function (e) {
      var v = V9();
      if (!v) return;
      var add = e.target.closest('#v9DdayAdd');
      if (add) {
        var opts = Object.keys(DD_CAT).map(function (k) {
          return '<option value="' + k + '">' + DD_CAT[k].e + ' ' + DD_CAT[k].n + '</option>';
        }).join('');
        F.openSheet('<h3>＋ 디데이 추가</h3>' +
          '<div class="sdesc">가족 누구나 넣고 지울 수 있어요. 등록한 사람과 날짜가 함께 남습니다.</div>' +
          '<div class="form-row"><label>분류</label><select class="field" id="v9DdCat">' + opts + '</select></div>' +
          '<div class="form-row"><label>제목</label><input class="field" id="v9DdT" maxlength="20" placeholder="예: 지율 생일, 창설기념일, 제주 여행"></div>' +
          '<div class="form-row"><label>기준 날짜</label><input class="field" id="v9DdD" type="date" value="' + todayYmd() + '"></div>' +
          '<label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;margin-top:4px">' +
          '<input type="checkbox" id="v9DdRep" style="width:18px;height:18px"> 매년 반복 (생일·기념일)</label>' +
          '<div style="display:flex;gap:8px;margin-top:10px"><button type="button" class="btn ghost" data-sheet-close>취소</button>' +
          '<button type="button" class="btn" id="v9DdSave">추가</button></div>');
        var cs = $('v9DdCat'), rp = $('v9DdRep');
        var syncRep = function () { rp.checked = !!ddCat(cs.value).rep; };
        cs.onchange = syncRep; syncRep();
        $('v9DdSave').onclick = function () {
          var t = ($('v9DdT').value || '').trim(), dd = $('v9DdD').value;
          if (!t) { toast('제목을 적어 주세요'); return; }
          if (!dd) { toast('날짜를 골라 주세요'); return; }
          var v2 = V9();
          var id = 'd' + now().toString(36) + Math.random().toString(36).slice(2, 4);
          v2.ddays[id] = { t: t.slice(0, 20), d: dd, c: cs.value, rep: rp.checked ? 1 : 0, by: mid(), at: now() };
          save();
          logEdit('디데이 추가', t.slice(0, 20) + ' · ' + dd);
          F.closeSheet();
          $('v9DdayBody').__sig = null;
          renderDday();
          toast('디데이를 추가했어요');
        };
        return;
      }
      var bs = e.target.closest('#v9BirthSet');
      if (bs) {
        var mems = F.members();
        F.openSheet('<h3>🎂 가족 생일 등록</h3>' +
          '<div class="sdesc">가족 저장소에 한 번만 넣어 두면 D-day와 생일까지 남은 날이 자동으로 계산돼요.</div>' +
          mems.map(function (m) {
            var cur = '';
            try { cur = (F.doc().members[m.id] || {}).birth || ''; } catch (err) { cur = ''; }
            return '<div class="form-row"><label>' + esc(m.emoji || '') + ' ' + esc(m.name) + '</label>' +
              '<input class="field" data-v9birth="' + esc(m.id) + '" type="date" value="' + esc(cur) + '"></div>';
          }).join('') +
          '<div style="display:flex;gap:8px;margin-top:6px"><button type="button" class="btn ghost" data-sheet-close>취소</button>' +
          '<button type="button" class="btn" id="v9BirthSave">저장</button></div>');
        $('v9BirthSave').onclick = function () {
          var D = F.doc();
          var n = 0;
          document.querySelectorAll('[data-v9birth]').forEach(function (inp) {
            var id = inp.getAttribute('data-v9birth');
            var val = (inp.value || '').trim();
            if (!D.members[id]) return;
            if (val) { D.members[id].birth = val; D.members[id].at = now(); n++; }
            else if (D.members[id].birth) { delete D.members[id].birth; D.members[id].at = now(); n++; }
          });
          if (!n) { toast('생일을 한 명 이상 넣어 주세요'); return; }
          save();
          logEdit('가족 생일 수정', n + '명');
          F.closeSheet();
          if ($('v9DdayBody')) $('v9DdayBody').__sig = null;
          renderDday();
          toast('🎂 가족 생일을 저장했어요');
        };
        return;
      }
      var del = e.target.closest('[data-v9ddel]');
      if (del) {
        var did = del.getAttribute('data-v9ddel');
        var it = v.ddays[did];
        if (!it) return;
        F.openSheet('<h3>디데이 삭제</h3>' +
          '<div class="sdesc">' + esc(it.t || '') + ' · ' + esc(dFmt(it.d || '')) + '<br>가족 모두에게서 지워져요.</div>' +
          (it.by ? '<div class="sdesc">등록: ' + memEmoji(it.by) + ' ' + esc(memName(it.by)) + (it.at ? ' · ' + dShort(it.at) : '') + '</div>' : '') +
          '<div style="display:flex;gap:8px;margin-top:10px"><button type="button" class="btn ghost" data-sheet-close>취소</button>' +
          '<button type="button" class="btn" id="v9DdDel" style="background:#D9534F">삭제</button></div>');
        $('v9DdDel').onclick = function () {
          var v2 = V9();
          if (v2.ddays[did]) {
            v2.ddays[did].del = 1; v2.ddays[did].dat = now(); v2.ddays[did].dby = mid();
            save();
            logEdit('디데이 삭제', (v2.ddays[did].t || '') + ' · ' + (v2.ddays[did].d || ''));
          }
          F.closeSheet();
          $('v9DdayBody').__sig = null;
          renderDday();
          toast('디데이를 삭제했어요');
        };
        return;
      }
    });
  }

  /* ============================================================
     ⑤ 학교·교육 소식 / ⑥ 파주 주변 나들이·행사 — 데이터 분리형 경량 피드
     · 기사·행사 내용은 코드에 넣지 않는다. family/family_feed.json 하나에만 둔다.
     · 갱신은 그 파일만 바꿔 끼우면 되고(포털 HTML/JS 재배포 불필요), 포털은
       fetch('./family_feed.json', {cache:'no-store'}) 로 읽어 마지막 성공본을
       localStorage 에 남겨 두었다가 연결이 없을 때 그걸 그린다.
     · 예전의 '교육·학습 사이트 9곳' 긴 목록은 아래 짧은 바로가기 칩으로 접었다.
   ============================================================ */
  var FEED_URL = './family_feed.json';
  var FEED_LS = 'sgf9_feed_v1';
  var FEED_TTL = 10 * 60 * 1000;   /* 탭을 다시 열 때 10분 안이면 그대로 쓴다 */
  var feedCache = null, feedBusy = false;
  var EDU_SITES = [
    { e: '📺', n: 'EBS 학습', u: 'https://www.ebs.co.kr/' },
    { e: '📐', n: 'EBSMath', u: 'https://www.ebsmath.co.kr/' },
    { e: '🧭', n: '교육과정', u: 'https://ncic.re.kr/' },
    { e: '🎓', n: '커리어넷', u: 'https://www.career.go.kr/' },
    { e: '📚', n: '어린이청소년도서관', u: 'https://www.nlcy.go.kr/' },
    { e: '🏛️', n: '국립중앙도서관', u: 'https://www.nl.go.kr/' },
    { e: '📖', n: '두산백과', u: 'https://www.doopedia.co.kr/' },
    { e: '📝', n: '수능정보', u: 'https://www.suneung.re.kr/main.do?s=suneung' },
    { e: '🎮', n: '게임물관리위', u: 'https://www.grac.or.kr/' }
  ];
  function fShort(ds) {
    var p = String(ds || '').split('-');
    return p.length === 3 ? (p[1] + '.' + p[2]) : String(ds || '');
  }
  function feedRow(x, isLocal) {
    var meta = isLocal ? ((x.p ? '📍 ' + x.p : '') + (x.w ? ' · ' + x.w : '')) : '';
    var src = [];
    if (x.s) src.push(x.s);
    if (x.d) src.push(x.d === '상시' ? '상시' : fShort(x.d));
    return '<a class="fd9" href="' + esc(x.u) + '" target="_blank" rel="noopener">' +
      (x.c ? '<span class="fd9-tag">' + esc(x.c) + '</span>' : '') +
      '<b>' + esc(x.t || '') + '</b>' +
      (meta ? '<span class="fd9-meta">' + esc(meta) + '</span>' : '') +
      (x.m ? '<small>' + esc(x.m) + '</small>' : '') +
      (src.length ? '<em>' + esc(src.join(' · ')) + '</em>' : '') + '</a>';
  }
  function feedBusyHtml(what) {
    return '<div class="fd9-skel"><span>⏳</span> ' + esc(what) + ' 불러오는 중…</div>';
  }
  function paintFeed() {
    paintFortunes();   /* 같은 피드 파일(family_feed.json)의 fortunes·constellations·memberGuides·magazine 을 함께 그린다 */
    paintMagazine();
    var d = feedCache && feedCache.data;
    var eBox = $('v9NewsBody'), lBox = $('v9LocalBody');
    var subE = $('v9NewsSub'), subL = $('v9LocalSub');
    if (!d) {
      if (eBox) { eBox.__sig = null; eBox.innerHTML = feedBusyHtml('교육 소식'); }
      if (lBox) { lBox.__sig = null; lBox.innerHTML = feedBusyHtml('나들이·행사'); }
      return;
    }
    var stale = feedCache.fromCache ? '<div class="hint">📴 저장해 둔 소식이에요. 연결되면 새 소식으로 바뀌어요.</div>' : '';
    if (eBox) {
      var eh = (d.edu || []).map(function (x) { return feedRow(x, false); }).join('') +
        '<div class="fd9-chips">' + EDU_SITES.map(function (s) {
          return '<a class="fd9-chip" href="' + esc(s.u) + '" target="_blank" rel="noopener">' + s.e + ' ' + esc(s.n) + '</a>';
        }).join('') + '<button type="button" class="fd9-chip fd9-re" id="v9FeedRefresh">↻ 새로고침</button></div>' + stale;
      if (eBox.__sig !== eh) { eBox.__sig = eh; eBox.innerHTML = eh; }
    }
    if (lBox) {
      var lh = (d.local || []).map(function (x) { return feedRow(x, true); }).join('') +
        ((d.spots || []).length ? '<div class="fd9-spots"><b>🏞️ 가까운 나들이</b>' + d.spots.map(function (s) {
          return '<a href="' + esc(s.u) + '" target="_blank" rel="noopener"><i>' + esc(s.n) + '</i><small>' + esc(s.d || '') + '</small></a>';
        }).join('') + '</div>' : '') + stale;
      if (lBox.__sig !== lh) { lBox.__sig = lh; lBox.innerHTML = lh; }
    }
    if (subE) { var t1 = '업데이트 ' + fShort(d.upd || ''); if (subE.textContent !== t1) subE.textContent = t1; }
    if (subL) { var t2 = '파주·고양 ' + ((d.local || []).length) + '건'; if (subL.textContent !== t2) subL.textContent = t2; }
  }
  function feedLoad(force) {
    if (feedBusy) return;
    if (!force && feedCache && (now() - feedCache.at) < FEED_TTL) { paintFeed(); return; }
    feedBusy = true;
    var settled = false;
    var done = function (data, fromCache) {
      if (settled && !force) { /* 첫 응답만 반영 */ }
      settled = true;
      feedBusy = false;
      feedCache = { data: data, at: now(), fromCache: !!fromCache };
      paintFeed();
    };
    var fromStore = function () {
      var ls = null;
      try { ls = JSON.parse(localStorage.getItem(FEED_LS) || 'null'); } catch (err) { ls = null; }
      if (ls && ls.data) done(ls.data, true);
      else { feedBusy = false; done(null, false); }
    };
    var p;
    try { p = fetch(FEED_URL, { cache: 'no-store' }); }
    catch (err) { fromStore(); return; }
    setTimeout(function () { if (!feedCache) fromStore(); }, 7000);   /* 느린 연결 대비 */
    p.then(function (r) {
      if (!r || !r.ok) throw new Error('HTTP ' + (r && r.status));
      return r.json();
    }).then(function (j) {
      if (!j || (!j.edu && !j.local)) throw new Error('빈 피드');
      try { localStorage.setItem(FEED_LS, JSON.stringify({ data: j, at: now() })); } catch (err) {}
      done(j, false);
    }).catch(function () { if (!feedCache) fromStore(); });
  }
  function renderFeed() {
    if (feedCache) paintFeed();
    else feedLoad(false);
  }
  function wireFeed() {
    document.addEventListener('click', function (e) {
      var b = e.target.closest('#v9FeedRefresh');
      if (!b) return;
      e.preventDefault();
      feedLoad(true);
      setTimeout(function () { if (feedCache) toast('↻ 새 소식을 받았어요'); }, 1200);
    });
  }

  /* ============================================================
     ⑫ 🐲 오늘 우리 가족 띠 운세
     · 띠는 코드가 아니라 구성원 생일(저장소 m.birth)의 연도로 계산한다.
     · 운세 문구는 family_feed.json 의 fortunes 한 곳에만 둔다(포털 코드 재배포 없이 매일 교체):
       { date: "YYYY-MM-DD", zodiacs: { "쥐": {summary, luck, color, hex, num}, … 12띠 } }
     · 위 ⑤ 피드와 같은 파일·같은 fetch 를 쓰므로 데이터 소모가 늘지 않는다.
     · 아침 6시 스케줄이 fortunes 만 갈아 끼우면 다음 날 화면에 새 운세가 뜬다.
   ============================================================ */
  var fzAll = false, starAll = false, fzSelId = null, magCat = '전체', quizOpen = {};
  function zzFam() {
    return memList().filter(function (m) { return m && m.id && birthOf(m.id); })
      .map(function (m) {
        var b = birthOf(m.id);
        var z = zzOf(b);
        var st = starSignOf(b);
        return z ? { id: m.id, name: m.name || '가족', role: m.role || '', emoji: m.emoji || '🧑', birth: b, z: z, star: st } : null;
      }).filter(function (x) { return !!x; });
  }
  function fzStars(n) {
    var k = Math.max(0, Math.min(5, Number(n) || 0));
    var s = '';
    for (var i = 0; i < 5; i++) s += i < k ? '★' : '☆';
    return s;
  }
  function fzFeed() {
    var f = feedCache && feedCache.data && feedCache.data.fortunes;
    return (f && f.zodiacs) ? f : null;
  }
  function guideForMember(x, guides) {
    if (!guides || !guides.length) return null;
    for (var i = 0; i < guides.length; i++) {
      var g = guides[i];
      if ((x.role && g.key === x.role) || (x.birth && g.birth === x.birth) || (x.name && g.name.indexOf(x.name) >= 0)) return g;
    }
    return null;
  }
  function paintFortunes() {
    var body = $('v9FortuneBody'), sub = $('v9FortuneDate');
    if (!body) return;
    var f = fzFeed(), d = feedCache && feedCache.data, yk = todayYmd();
    if (!f) {
      var busy = '<div class="fd9-skel"><span>⏳</span> 우리 가족 띠·별자리 불러오는 중…</div>';
      if (body.__sig !== busy) { body.__sig = busy; body.innerHTML = busy; }
      if (sub && sub.textContent !== '불러오는 중') sub.textContent = '불러오는 중';
      return;
    }
    var zs = f.zodiacs, fam = zzFam();
    var cs = (d && d.constellations) || {};
    var guides = (d && d.memberGuides) || [];
    var dayTxt = fShort(f.date || yk);
    var html = '';
    if (fam.length) {
      var meObj = F && F.me && F.me();
      if (!fzSelId || !fam.some(function (x) { return x.id === fzSelId; })) {
        fzSelId = (meObj && fam.some(function (x) { return x.id === meObj.id; })) ? meObj.id : fam[0].id;
      }
      /* ① 가족 전원 띠·별자리 선택 탭 */
      html += '<div class="fo9-tabs">' + fam.map(function (x) {
        var active = x.id === fzSelId;
        return '<button type="button" class="fo9-tab' + (active ? ' on' : '') + '" data-fmem="' + esc(x.id) + '">' +
          '<span>' + esc(x.emoji) + ' ' + esc(x.name) + '</span>' +
          '<small>' + x.z.e + x.z.n + ' · ' + (x.star ? x.star.e + x.star.n : '') + '</small>' +
          '</button>';
      }).join('') + '</div>';
      /* ② 선택된 가족의 띠 + 별자리 + 조합 스토리 + 맞춤 참고 자료 */
      var cur = fam.filter(function (x) { return x.id === fzSelId; })[0] || fam[0];
      var zo = zs[cur.z.n];
      var so = cur.star ? cs[cur.star.n] : null;
      var mg = guideForMember(cur, guides);
      html += '<div class="fo9-spotlight">' +
        '<div class="fo9-sp-head">' +
          '<div class="fo9-sp-badges">' +
            '<span class="fo9-pill z">' + cur.z.e + ' ' + esc(cur.z.n) + '띠</span>' +
            (cur.star ? '<span class="fo9-pill s">' + cur.star.e + ' ' + esc(cur.star.n) + (so && so.range ? ' (' + esc(so.range) + ')' : '') + '</span>' : '') +
            (so && so.elem ? '<span class="fo9-pill e">✨ ' + esc(so.elem) + '의 기운</span>' : '') +
          '</div>' +
          '<div class="fo9-sp-birth">🎂 ' + esc(cur.birth) + '</div>' +
        '</div>' +
        (mg && mg.combo ? '<div class="fo9-combo">' + esc(mg.combo) + '</div>' : '') +
        (mg && mg.strengths && mg.strengths.length ? '<div class="fo9-chips" style="margin:6px 0 8px">' + mg.strengths.map(function (st) {
          return '<span class="fo9-chip">💫 ' + esc(st) + '</span>';
        }).join('') + '</div>' : '') +
        '<div class="fo9-duo">' +
          '<div class="fo9-box">' +
            '<b>' + cur.z.e + ' 오늘의 ' + esc(cur.z.n) + '띠 운세</b>' +
            (zo ? '<p>' + esc(zo.summary || '') + '</p>' +
              '<div class="fo9-chips">' +
              '<span class="fo9-chip">' + esc(fzStars(zo.luck)) + '</span>' +
              (zo.color ? '<span class="fo9-chip"><i class="fo9-dot" style="background:' + esc(zo.hex || '#CBD5E1') + '"></i>' + esc(zo.color) + '</span>' : '') +
              (zo.num ? '<span class="fo9-chip">🔢 ' + esc(zo.num) + '</span>' : '') +
              '</div>' : '<p>오늘 운세 준비 중이에요.</p>') +
          '</div>' +
          (cur.star && so ? '<div class="fo9-box star">' +
            '<b>' + cur.star.e + ' ' + esc(cur.star.n) + ' 오늘 &amp; 성향</b>' +
            '<p>' + esc(so.today || '') + '</p>' +
            '<div class="fo9-chips">' +
            '<span class="fo9-chip">💡 ' + esc(so.trait || '') + '</span>' +
            (so.item ? '<span class="fo9-chip">🍀 ' + esc(so.item) + '</span>' : '') +
            (so.match ? '<span class="fo9-chip">💞 궁합: ' + esc(so.match) + '</span>' : '') +
            '</div></div>' : '') +
        '</div>' +
        (mg && mg.refs && mg.refs.length ? '<div class="fo9-refs"><div class="fo9-refs-h">📚 ' + esc(cur.name) + ' 맞춤 참고 자료</div>' +
          mg.refs.map(function (r) {
            return '<div class="fo9-ref"><b>' + esc(r.t) + '</b><small>' + esc(r.m) + '</small></div>';
          }).join('') + '</div>' : '') +
      '</div>';
      /* ③ 나머지 가족 한줄 요약 */
      html += '<div class="fo9-mini-list">' + fam.map(function (x) {
        var o = zs[x.z.n];
        return '<button type="button" class="fo9-mini' + (x.id === fzSelId ? ' on' : '') + '" data-fmem="' + esc(x.id) + '">' +
          '<span>' + esc(x.emoji) + ' ' + esc(x.name) + '</span>' +
          '<em>' + x.z.e + x.z.n + ' · ' + (x.star ? x.star.e + x.star.n : '') + '</em>' +
          '<b>' + (o ? esc(fzStars(o.luck)) : '') + '</b>' +
        '</button>';
      }).join('') + '</div>';
    } else {
      html = '<div class="v4-empty">🎂 가족 생일을 등록하면 각자의 띠·별자리와 맞춤 자료가 여기 나와요.' +
        '<div style="margin-top:8px;display:flex;justify-content:center"><button type="button" class="btn soft" data-v9fbirth="1" style="width:auto;min-height:0;height:auto;padding:8px 14px;font-size:12px;border-radius:11px">🎂 가족 생일 등록</button></div></div>';
    }
    html += '<div class="fo9-foot" style="display:flex;gap:6px">' +
      '<button type="button" class="btn soft" id="v9FzAll" style="flex:1;padding:9px 8px;font-size:12px">' + (fzAll ? '12띠 접기' : '🐲 전체 12띠') + '</button>' +
      '<button type="button" class="btn soft" id="v9StarAll" style="flex:1;padding:9px 8px;font-size:12px">' + (starAll ? '12별자리 접기' : '✨ 전체 12별자리') + '</button>' +
      '</div>';
    if (fzAll) {
      html += '<div class="fo9-all">' + ZZ.map(function (z) {
        var o = zs[z.n] || {};
        var mine = fam.some(function (x) { return x.z.n === z.n; });
        return '<div class="fo9-line' + (mine ? ' mine' : '') + '">' +
          '<span class="zz">' + z.e + '</span><b>' + esc(z.n) + '</b>' +
          '<small>' + esc(o.summary || '–') + '</small>' +
          '<span class="st">' + (o.luck ? esc(fzStars(o.luck)) : '') + '</span></div>';
      }).join('') + '</div>';
    }
    if (starAll) {
      html += '<div class="fo9-all">' + STARS.map(function (st) {
        var o = cs[st.n] || {};
        var mine = fam.some(function (x) { return x.star && x.star.n === st.n; });
        return '<div class="fo9-line' + (mine ? ' mine' : '') + '">' +
          '<span class="zz">' + st.e + '</span><b>' + esc(st.n.replace('자리', '')) + '</b>' +
          '<small>' + esc((o.range ? '[' + o.range + '] ' : '') + (o.today || o.trait || '–')) + '</small>' +
          '<span class="st">' + esc(o.elem || '') + '</span></div>';
      }).join('') + '</div>';
    }
    if (String(f.date || '') !== yk) {
      html += '<div class="hint">📴 ' + esc(dayTxt) + ' 운세예요. 새 운세는 매일 아침 6시에 올라와요.</div>';
    }
    if (body.__sig !== html) { body.__sig = html; body.innerHTML = html; }
    if (sub) {
      var t = dayTxt + ' · 띠·별자리';
      if (sub.textContent !== t) sub.textContent = t;
    }
  }
  function paintMagazine() {
    var body = $('v9MagBody'), sub = $('v9MagSub');
    if (!body) return;
    var list = (feedCache && feedCache.data && feedCache.data.magazine) || [];
    if (!list.length) {
      var busy = '<div class="fd9-skel"><span>⏳</span> 가족 매거진 불러오는 중…</div>';
      if (body.__sig !== busy) { body.__sig = busy; body.innerHTML = busy; }
      return;
    }
    var cats = ['전체'];
    list.forEach(function (x) { if (x.c && cats.indexOf(x.c) < 0) cats.push(x.c); });
    var filtered = magCat === '전체' ? list : list.filter(function (x) { return x.c === magCat; });
    var html = '<div class="mag9-cats">' + cats.map(function (c) {
      return '<button type="button" class="mag9-cat' + (c === magCat ? ' on' : '') + '" data-magcat="' + esc(c) + '">' + esc(c) + '</button>';
    }).join('') + '</div>';
    html += filtered.map(function (x, idx) {
      var qHtml = '';
      if (x.quiz && x.quiz.length) {
        qHtml = '<div class="mag9-quiz">' + x.quiz.map(function (q, qi) {
          var qid = magCat + ':' + idx + ':' + qi;
          var open = !!quizOpen[qid];
          return '<div class="mag9-qi">' +
            '<div class="mag9-q">' + esc(q.q) + '</div>' +
            '<button type="button" class="mag9-qbtn" data-quiztoggle="' + esc(qid) + '">' + (open ? '🙈 정답 가리기' : '💡 정답 보기') + '</button>' +
            (open ? '<div class="mag9-a">' + esc(q.a) + '</div>' : '') +
          '</div>';
        }).join('') + '</div>';
      }
      return '<div class="mag9-card">' +
        (x.c ? '<span class="fd9-tag">' + esc(x.c) + '</span>' : '') +
        '<b>' + esc(x.t || '') + '</b>' +
        '<p>' + esc(x.m || '') + '</p>' +
        qHtml +
      '</div>';
    }).join('');
    if (body.__sig !== html) { body.__sig = html; body.innerHTML = html; }
    if (sub) {
      var st = list.length + '편 · 읽을거리';
      if (sub.textContent !== st) sub.textContent = st;
    }
  }
  /* 홈 꾸미기 순서(layout.order)에 이 카드가 아직 없으면 디데이 바로 아래에 둔다.
     가족이 홈 꾸미기에서 순서를 정해 두면 그 순서를 그대로 존중한다(저장소에 쓰지 않음). */
  function placeFortune() {
    var home = $('view-home'), fz = $('v9FortuneCard'), dd = $('v9DdayCard');
    if (!home || !fz) return;
    var v = V9();
    var ord = (v && v.layout && v.layout.order) || [];
    if (ord.length && ord.indexOf('v9FortuneCard') >= 0) return;
    if (dd && dd.parentNode === home) {
      if (fz.previousSibling !== dd) home.insertBefore(fz, dd.nextSibling);
    } else if (home.lastChild !== fz) {
      home.appendChild(fz);
    }
  }
  function renderFortunes() { paintFortunes(); paintMagazine(); }
  function wireFortunes() {
    document.addEventListener('click', function (e) {
      var mb = e.target.closest('[data-fmem]');
      if (mb) {
        fzSelId = mb.getAttribute('data-fmem');
        var b = $('v9FortuneBody');
        if (b) b.__sig = null;
        paintFortunes();
        return;
      }
      if (e.target.closest('#v9FzAll')) {
        fzAll = !fzAll;
        var b1 = $('v9FortuneBody');
        if (b1) b1.__sig = null;
        paintFortunes();
        return;
      }
      if (e.target.closest('#v9StarAll')) {
        starAll = !starAll;
        var b2 = $('v9FortuneBody');
        if (b2) b2.__sig = null;
        paintFortunes();
        return;
      }
      var mc = e.target.closest('[data-magcat]');
      if (mc) {
        magCat = mc.getAttribute('data-magcat') || '전체';
        var mbd = $('v9MagBody');
        if (mbd) mbd.__sig = null;
        paintMagazine();
        return;
      }
      var qt = e.target.closest('[data-quiztoggle]');
      if (qt) {
        var qid = qt.getAttribute('data-quiztoggle');
        quizOpen[qid] = !quizOpen[qid];
        var mbd2 = $('v9MagBody');
        if (mbd2) mbd2.__sig = null;
        paintMagazine();
        return;
      }
      if (e.target.closest('[data-v9fbirth]')) {
        var bset = $('v9BirthSet');
        if (bset) bset.click();
        return;
      }
    });
  }

  /* ============================================================
     ⑥ 이번 주말 추천 + 주변 장소 검색
     ============================================================ */
  var WEEKEND = [
    { do: [{ t: '가까운 산 등산 + 맑은 공기 산책', q: '가까운 등산 코스' }, { t: '미술관·전시 산책', q: '미술관 전시' }], eat: [{ t: '당면찌개·버섯전골', q: '당면찌개 맛집' }, { t: '국수·칼국수', q: '국수 맛집' }] },
    { do: [{ t: '근교 드라이브 + 사진 산책', q: '드라이브 코스' }, { t: '우리 농산물 장보기·삼겹 바베큐', q: '농산물 직거래 장터' }], eat: [{ t: '집에서 피자·수제버거 데이', q: '홈메이드 피자 레시피' }, { t: '숯불 갈비·한판 구이', q: '숯불 갈비 맛집' }] },
    { do: [{ t: '동네 공원 자전거·피크닉', q: '공원 피크닉' }, { t: '영화관 한 편 + 팝콘', q: '영화관 상영작' }], eat: [{ t: '족발·보쌈 주말 특식', q: '족발 맛집' }, { t: '떡볶이·튀김 나들이', q: '분식 맛집' }] },
    { do: [{ t: '수영·헬스 가족 배찌', q: '수영장' }, { t: '보드게임 카페 오후', q: '보드게임 카페' }], eat: [{ t: '마라탕·훠궈 도전', q: '마라탕 훠궈' }, { t: '초콜릿 카페 브런치', q: '브런치 카페' }] }
  ];
  function weekIdx() {
    var t = new Date();
    var start = new Date(t.getFullYear(), 0, 1);
    var wk = Math.floor((t - start) / (7 * 86400000));
    return wk;
  }
  function mapLinks(q) {
    var e = encodeURIComponent(q);
    return { n: 'https://map.naver.com/p/search/' + e, k: 'https://map.kakao.com/link/search/' + e };
  }
  function renderWeekend() {
    var box = $('v9WkBody');
    if (!box) return;
    var w = WEEKEND[weekIdx() % WEEKEND.length];
    function item(x) {
      var l = mapLinks(x.q);
      return '<div class="wk9-item"><b>' + esc(x.t) + '</b>' +
        '<span class="lk"><a href="' + l.n + '" target="_blank" rel="noopener">네이버지도</a><a href="' + l.k + '" target="_blank" rel="noopener">카카오맵</a></span></div>';
    }
    var html = '<div class="wk9"><div class="wk9-col"><div class="wk9-h">🚗 이번 주말 할 것</div>' + w.do.map(item).join('') + '</div>' +
      '<div class="wk9-col"><div class="wk9-h">🍽️ 이번 주말 먹을 것</div>' + w.eat.map(item).join('') + '</div></div>' +
      '<div class="wk9-near"><span>🔍 주변 장소 바로 검색:</span>' +
      ['맛집', '카페', '공원', '영화관', '볼링장'].map(function (k) {
        var l = mapLinks(k);
        return '<a href="' + l.n + '" target="_blank" rel="noopener">' + k + '·N</a><a href="' + l.k + '" target="_blank" rel="noopener">' + k + '·K</a>';
      }).join('') + '</div>';
    if (box.__sig !== html) { box.__sig = html; box.innerHTML = html; }
  }

  /* ============================================================
     ⑦ 개인별 목표 배너
     ============================================================ */
  function renderGoals() {
    var v = V9(), box = $('v9GoalsBody');
    if (!v || !box) return;
    var ms = F.members();
    var html = ms.map(function (m) {
      var g = v.goals[m.id] || {};
      var cheers = v.goalCheer[m.id] ? count(v.goalCheer[m.id]) : 0;
      var mine = me() && m.id === me().id;
      return '<div class="gl9">' +
        '<div class="gl9-head">' + (m.emoji || '🧑') + ' <b>' + esc(m.name) + '</b>' + (mine ? ' <span class="gl9-mine">내 목표</span>' : '') + '</div>' +
        '<div class="gl9-row"><span>📅 이번 주</span><b>' + (g.week ? esc(g.week) : '<i class="gl9-empty">아직 없어요</i>') + '</b></div>' +
        '<div class="gl9-row"><span>🗓️ 이번 달</span><b>' + (g.month ? esc(g.month) : '<i class="gl9-empty">아직 없어요</i>') + '</b></div>' +
        '<div class="gl9-row"><span>🌟 장래희망</span><b>' + (g.dream ? esc(g.dream) : '<i class="gl9-empty">아직 없어요</i>') + '</b></div>' +
        '<div class="gl9-acts">' +
        (mine ? '<button type="button" class="btn soft" data-v9goaledit="' + m.id + '" style="padding:8px 14px;font-size:12.5px">✏️ 내 목표 쓰기</button>' : '') +
        (!mine && me() ? '<button type="button" class="btn soft" data-v9goalearn="' + m.id + '" style="padding:8px 14px;font-size:12.5px">👏 응원하기 ' + (cheers ? cheers : '') + '</button>' : '') +
        '</div></div>';
    }).join('');
    if (box.__sig !== html) { box.__sig = html; box.innerHTML = html; }
  }
  function wireGoals() {
    document.addEventListener('click', function (e) {
      var v = V9();
      if (!v) return;
      var ed = e.target.closest('[data-v9goaledit]');
      if (ed) {
        var gv = V9();
        var g = gv.goals[ed.getAttribute('data-v9goaledit')] || {};
        F.openSheet('<h3>🎯 내 목표 쓰기</h3>' +
          '<div class="form-row"><label>이번 주 목표</label><input class="field" id="v9GlW" maxlength="40" value="' + esc(g.week || '') + '" placeholder="예: 수학 20페이지"></div>' +
          '<div class="form-row"><label>이번 달 목표</label><input class="field" id="v9GlM" maxlength="40" value="' + esc(g.month || '') + '" placeholder="예: 책 한 권 끝내기"></div>' +
          '<div class="form-row"><label>장래희망</label><input class="field" id="v9GlD" maxlength="40" value="' + esc(g.dream || '') + '" placeholder="예: 과학자, 축구선수"></div>' +
          '<div style="display:flex;gap:8px;margin-top:6px"><button type="button" class="btn ghost" data-sheet-close>취소</button><button type="button" class="btn" id="v9GlSave">저장</button></div>');
        $('v9GlSave').onclick = function () {
          var id = me().id;
          var v2 = V9();
          v2.goals[id] = { week: ($('v9GlW').value || '').trim(), month: ($('v9GlM').value || '').trim(), dream: ($('v9GlD').value || '').trim(), at: now() };
          save();
          logEdit('목표 배너 수정', memName(id) + '의 목표 갱신');
          F.closeSheet();
          $('v9GoalsBody').__sig = null;
          renderGoals();
          toast('🎯 목표를 저장했어요 — 가족이 응원할 거예요!');
        };
        return;
      }
      var ch = e.target.closest('[data-v9goalearn]');
      if (ch) {
        var id = ch.getAttribute('data-v9goalearn');
        var v2 = V9();
        if (!v2.goalCheer[id]) v2.goalCheer[id] = {};
        v2.goalCheer[id][mid()] = now();
        save();
        $('v9GoalsBody').__sig = null;
        renderGoals();
        toast('👏 ' + memName(id) + '에게 응원을 보냈어요');
      }
    });
  }

  /* ============================================================
     ⑧ 수면시간·피로도·에너지
     ============================================================ */
  function sleepOf(mid2) {
    var v = V9();
    return v ? (v.sleep[mid2] || {}) : {};
  }
  function computeSleep(rec, wakeTs) {
    var hours = rec.bedAt && wakeTs ? (wakeTs - rec.bedAt) / 3600000 : (rec.autoHours || 0);
    hours = clamp(hours, 0, 13);
    if (!hours) return null;
    var over = Math.max(0, hours - 8.5), under = Math.max(0, 7 - hours);
    var fatigue = clamp(Math.round(under * 22 + over * 8), 0, 100);
    var energy = clamp(100 - fatigue - (hours < 5 ? 20 : 0), 5, 100);
    return { hours: Math.round(hours * 10) / 10, fatigue: fatigue, energy: energy };
  }
  function saveSleep(v, patch) {
    var id = mid();
    var rec = v.sleep[id] || (v.sleep[id] = {});
    Object.keys(patch).forEach(function (k) { rec[k] = patch[k]; });
    rec.at = now();
    save();
    /* 다마고치 컨디션 연동: 하루 7시간 이상 자면 내 다마고치 에너지 +8 */
    var t = v.tama[id];
    if (t && patch.hours >= 7) {
      t.energy = clamp(Math.round((t.energy || 50) + 8), 0, 100);
      t.at = now();
      save();
    }
    $('v9SleepBody').__sig = null;
    renderSleep();
  }
  function renderSleep() {
    var v = V9(), box = $('v9SleepBody');
    if (!v || !box) return;
    var yk = todayYmd();
    var ms = F.members();
    var html = ms.map(function (m) {
      var r = v.sleep[m.id] || {};
      var s = computeSleep(r, r.wakeAt);
      var mine = me() && m.id === me().id;
      return '<div class="sl9' + (mine ? ' me' : '') + '">' +
        '<div class="sl9-n">' + (m.emoji || '🧑') + ' <b>' + esc(m.name) + '</b>' + (r.ymd === yk && r.bedAt && !r.wakeAt ? '<span class="sl9-zzz">😴 자는 중</span>' : '') + '</div>' +
        (s ?
          '<div class="sl9-stats">' +
          '<span>🌙 ' + s.hours + '시간</span>' +
          '<span>🥱 피로도 ' + s.fatigue + '%</span>' +
          '<span>⚡ 에너지 ' + s.energy + '%</span></div>' +
          '<div class="sl9-bar"><i style="width:' + s.energy + '%"></i></div>'
          : '<small class="sl9-none">기록 대기 중' + (mine ? ' — 아래 버튼으로 남겨 보세요' : '') + '</small>') +
        (mine ? '<div class="sl9-btns">' +
          '<button type="button" class="btn soft" id="v9Bed" style="padding:7px 12px;font-size:12px">😴 취침</button>' +
          '<button type="button" class="btn soft" id="v9Wake" style="padding:7px 12px;font-size:12px">☀️ 기상</button></div>' : '') +
        '</div>';
    }).join('');
    if (box.__sig !== html) { box.__sig = html; box.innerHTML = html; }
  }
  function wireSleep() {
    document.addEventListener('click', function (e) {
      var v = V9();
      if (!v) return;
      var bed = e.target.closest('#v9Bed');
      if (bed) {
        var v2 = V9();
        saveSleep(v2, { bedAt: now(), wakeAt: 0, ymd: todayYmd() });
        toast('😴 잘 자요 — 내일 아침 기상을 눌러 주세요');
        return;
      }
      var wake = e.target.closest('#v9Wake');
      if (wake) {
        var v3 = V9();
        var rec = v3.sleep[mid()] || {};
        if (!rec.bedAt) { toast('먼저 취침 기록을 눌렀어야 해요 — 그래도 기상으로 기록할게요'); }
        saveSleep(v3, { wakeAt: now(), ymd: todayYmd() });
        toast('☀️ 좋은 아침이에요!');
        return;
      }
    });
    /* 마지막 접속 종료 → 아침 첫 접속 자동 추정 */
    try {
      var sess = JSON.parse(localStorage.getItem(LS_SESS) || 'null');
      var v2 = V9();
      if (v2 && sess && sess.lastSeen) {
        var gap = now() - sess.lastSeen;
        var h0 = new Date(sess.lastSeen).getHours();
        var rec2 = v2.sleep[mid()] || {};
        if (gap > 3.5 * 3600000 && (h0 >= 20 || h0 <= 3) && !(rec2.ymd === todayYmd() && rec2.wakeAt)) {
          v2.sleep[mid()] = rec2;
          rec2.autoHours = Math.min(12, gap / 3600000);
          rec2.ymd = todayYmd();
          rec2.autoWake = now();
          rec2.at = now();
          save();
        }
      }
      localStorage.setItem(LS_SESS, JSON.stringify({ open: now(), lastSeen: now() }));
    } catch (e) {}
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        try { localStorage.setItem(LS_SESS, JSON.stringify({ open: now(), lastSeen: now() })); } catch (e) {}
        var v3 = V9();
        if (v3 && me()) { var r = v3.sleep[mid()] || (v3.sleep[mid()] = {}); r.lastSeen = now(); save(); }
      }
    });
  }

  /* ============================================================
     ⑨ 등교·귀가 안심 기록
     ============================================================ */
  /* 등교·귀가 기록 대상은 구성원 중 아이 역할 — 이름은 저장소(암호화된 DB)에서 읽는다 */
  var KID_ROLES = ['첫째아들', '둘째아들', '아들', '딸'];
  function kids() {
    return memList().filter(function (m) { return m && !m.d && KID_ROLES.indexOf(m.role) >= 0; })
      .map(function (m) { return { id: m.id, n: m.name || (m.role || '아이') }; });
  }
  function kidId() {
    /* 내가 아이면 본인, 부모면 카드 버튼으로 기록 */
    var r = roleOf();
    if (KID_ROLES.indexOf(r) < 0) return '';
    var mine = memList().filter(function (m) { return m && !m.d && m.role === r; })[0];
    return mine ? mine.id : '';
  }
  function roleOf() {
    var m = me();
    if (!m) return '';
    if (m.role) return m.role;
    return '';
  }
  function renderSchool() {
    var v = V9(), box = $('v9SchoolBody');
    if (!v || !box) return;
    var yk = todayYmd();
    var html = kids().map(function (k) {
      var day = (v.school[yk] || {})[k.id] || {};
      var step = function (t, done) { return '<span class="sc9-step' + (done ? ' on' : '') + '">' + t + '</span>'; };
      return '<div class="sc9"><div class="sc9-head">🎒 ' + esc(k.n) + '</div>' +
        '<div class="sc9-flow">' + step('🏠 출발 ' + (day.depart ? '✅ ' + F.hhmm(day.depart) : '–'), day.depart) +
        step('🏫 등교 ' + (day.arrive ? '✅ ' + F.hhmm(day.arrive) : '–'), day.arrive) +
        step('🏡 하교 도착 ' + (day.home ? '✅ ' + F.hhmm(day.home) : '–'), day.home) + '</div>' +
        (kidId() === k.id || isParent() ? '<div class="sc9-btns">' +
          '<button type="button" class="btn soft" data-v9sch="' + k.id + ':depart" style="padding:7px 10px;font-size:11.5px">🚶 출발</button>' +
          '<button type="button" class="btn soft" data-v9sch="' + k.id + ':arrive" style="padding:7px 10px;font-size:11.5px">🏫 도착</button>' +
          '<button type="button" class="btn soft" data-v9sch="' + k.id + ':home" style="padding:7px 10px;font-size:11.5px">🏡 집 도착</button></div>' : '') +
        '</div>';
    }).join('');
    if (!html) html = '<div class="v4-empty">아이 계정을 가족으로 등록하면(역할: 첫째아들·둘째아들) 여기에서 등교·귀가를 기록할 수 있어요.</div>';
    if (box.__sig !== html) { box.__sig = html; box.innerHTML = html; }
    var sum = $('v9SchoolSum');
    if (sum) {
      var ks = kids();
      var done = ks.filter(function (k) { var d = (v.school[yk] || {})[k.id] || {}; return d.depart && d.arrive && d.home; }).length;
      sum.textContent = '오늘 ' + done + '/' + ks.length + ' 안심 완료';
    }
  }
  function wireSchool() {
    document.addEventListener('click', function (e) {
      var v = V9();
      if (!v) return;
      var b = e.target.closest('[data-v9sch]');
      if (!b) return;
      var p = b.getAttribute('data-v9sch').split(':');
      var kid = p[0], step = p[1];
      var yk = todayYmd();
      var v2 = V9();
      if (!v2.school[yk]) v2.school[yk] = {};
      if (!v2.school[yk][kid]) v2.school[yk][kid] = {};
      var rec = v2.school[yk][kid];
      var label = step === 'depart' ? '등교 출발' : (step === 'arrive' ? '학교 도착' : '집 도착');
      var finish = function (loc) {
        rec[step] = now();
        rec[step + '_loc'] = loc || '';
        rec.at = now();
        save();
        logEdit('등하교 안심 기록', kid + ' ' + label + ' ' + F.hhmm(rec[step]));
        $('v9SchoolBody').__sig = null;
        renderSchool();
        toast('🎒 ' + label + ' ' + F.hhmm(rec[step]) + ' 기록 — 엄마·아빠가 보게 저장했어요');
      };
      /* 집 좌표는 코드에 두지 않는다 — 위치 태그 없이 누른 시각만 기록한다 */
      finish('');
    });
  }

  /* ============================================================
     ⑩ 홈 공동 꾸미기 + 수정 이력
     ============================================================ */
  var HOME_CARDS = [
    { id: 'v9MoodCard', n: '🎭 지금 우리 가족 기분' },
    { id: 'v9QuoteCard', n: '📖 오늘의 명언·가족 한마디' },
    { id: 'v9PodCard', n: '⭐ 오늘의 대표사진' },
    { id: 'famCalBanner', n: '📅 우리가족 달력' },
    { id: 'v9ShiftCard', n: '🗓️ 근무표·등교표' },
    { id: 'v9DdayCard', n: '🎂 가족 디데이' },
    { id: 'v9FortuneCard', n: '🐲✨ 우리 가족 띠·별자리 & 맞춤 자료' },
    { id: 'v9MagCard', n: '📰✨ 우리 가족 재미있는 정보 매거진' },
    { id: 'v17PraiseCard', n: '🌟 저 잘했어요!' },
    { id: 'v17MoneyCard', n: '💰 용돈 한눈에' },
    { id: 'briefCard', n: '☀️ 날씨·옷차림' },
    { id: 'v9GoalsCard', n: '🎯 가족 목표' },
    { id: 'v9SleepCard', n: '😴 수면·피로도·에너지' },
    { id: 'v9SchoolCard', n: '🎒 등교·귀가 안심' },
    { id: 'v23SbHomeCard', n: '🏅 상벌점 · 다음 달 용돈' },
    { id: 'v9NewsCard', n: '📰 교육·학습 사이트' },
    { id: 'v9WkCard', n: '🎡 주말 추천·주변 검색' },
    { id: 'v9LogCard', n: '🕘 홈 꾸미기 이력' }
  ];
  function cardList() {
    /* 실제 홈에 있는 카드들(내가 넣은 것 + 원래 있던 것) */
    var home = $('view-home');
    if (!home) return HOME_CARDS;
    var out = [];
    Array.prototype.forEach.call(home.children, function (ch) {
      var id = ch.id;
      if (!id) return;
      /* 꾸미기 버튼 줄·히어로는 카드가 아니므로 목록에서 뺀다 */
      if (ch.classList && ch.classList.contains('v9-editbar')) return;
      if (id === 'v10Hero') return;
      var known = HOME_CARDS.filter(function (c) { return c.id === id; })[0];
      if (known) out.push(known);
      else {
        var h = ch.querySelector && (ch.querySelector('h2') || ch.querySelector('b'));
        var name = h ? h.textContent.trim() : id;
        if (/p7strip/.test(id)) name = '📷 포토 스트립';
        out.push({ id: id, n: name, native: 1 });
      }
    });
    return out;
  }
  function applyLayout() {
    var v = V9(), home = $('view-home');
    if (!v || !home) return;
    var order = v.layout.order || [];
    var hidden = v.layout.hidden || [];
    order.forEach(function (id) {
      var el = document.getElementById(id);
      if (el && home === el.parentElement) home.appendChild(el);
    });
    cardList().forEach(function (c) {
      var el = document.getElementById(c.id);
      if (el) el.classList.toggle('v9-card-hidden', hidden.indexOf(c.id) >= 0 && !c.native_hidden);
    });
  }
  function decorateEdit() {
    var home = $('view-home');
    if (!home) return;
    if (home.querySelector('.v9-editbar')) return;
    var bar = document.createElement('div');
    bar.className = 'v9-editbar';
    bar.innerHTML = '<button type="button" class="btn ghost" id="v9Decorate">🪄 홈 꾸미기</button>';
    home.insertBefore(bar, home.firstChild);
    bar.addEventListener('click', function (e) {
      if (e.target.closest('#v9Decorate')) decorateSheet();
    });
  }
  function decorateSheet() {
    var v = V9();
    var cards = cardList();
    var known = {};
    cards.forEach(function (c) { known[c.id] = 1; });
    /* 지워진 구버전 카드(v9SbCard 등)의 옛 순서는 목록에서 빠진다 */
    var order = (v.layout.order || []).filter(function (id) { return known[id]; });
    cards.forEach(function (c) { if (order.indexOf(c.id) < 0) order.push(c.id); });
    var hidden = (v.layout.hidden || []).slice();
    var listHtml = function () {
      return order.map(function (id, i) {
        var c = cards.filter(function (x) { return x.id === id; })[0] || { n: id };
        var hid = hidden.indexOf(id) >= 0;
        return '<div class="ly9-row' + (hid ? ' off' : '') + '" data-id="' + esc(id) + '">' +
          '<span class="n">' + esc(c.n) + '</span>' +
          '<span class="ops">' +
          '<button type="button" data-up="' + i + '">▲</button>' +
          '<button type="button" data-dn="' + i + '">▼</button>' +
          '<button type="button" data-hid="' + i + '">' + (hid ? '보이기' : '숨기기') + '</button>' +
          '</span></div>';
      }).join('');
    };
    F.openSheet('<h3>🪄 우리 가족 홈 꾸미기</h3>' +
      '<div class="sdesc">배너·카드 순서와 표시 여부를 가족 누구나 바꿀 수 있어요. 바뀔 때마다 <b>누가·언제·무엇을</b> 바꿨는지 이력에 영구 기록돼요.</div>' +
      '<div id="ly9List">' + listHtml() + '</div>' +
      '<button type="button" class="btn" data-sheet-close style="margin-top:10px">이대로 저장</button>');
    var list = $('ly9List');
    list.addEventListener('click', function (e) {
      var up = e.target.closest('[data-up]');
      var dn = e.target.closest('[data-dn]');
      var hid = e.target.closest('[data-hid]');
      var change = '';
      if (up) {
        var i1 = Number(up.getAttribute('data-up'));
        if (i1 > 0) { var t1 = order[i1 - 1]; order[i1 - 1] = order[i1]; order[i1] = t1; change = '순서 변경'; }
      } else if (dn) {
        var i2 = Number(dn.getAttribute('data-dn'));
        if (i2 < order.length - 1) { var t2 = order[i2 + 1]; order[i2 + 1] = order[i2]; order[i2] = t2; change = '순서 변경'; }
      } else if (hid) {
        var i3 = Number(hid.getAttribute('data-hid'));
        var id3 = order[i3];
        var ix = hidden.indexOf(id3);
        if (ix >= 0) { hidden.splice(ix, 1); change = '표시 켬'; } else { hidden.push(id3); change = '숨김'; }
      }
      if (change) {
        list.innerHTML = listHtml();
        /* 즉시 반영 */
        var v2 = V9();
        v2.layout = { order: order, hidden: hidden, by: mid(), at: now() };
        save();
        applyLayout();
        logEdit('홈 꾸미기 ' + change, order[i3 || i1 || i2] || '');
        $('v9LogBody').__sig = null;
        renderLog();
      }
    });
  }
  function renderLog() {
    var v = V9(), box = $('v9LogBody');
    if (!v || !box) return;
    var es = Object.keys(v.editLog).map(function (k) { return v.editLog[k]; })
      .filter(function (x) { return x && typeof x === 'object'; })
      .sort(function (a, b) { return (b.at || 0) - (a.at || 0); })
      .slice(0, 8);
    var html = es.length ? es.map(function (x) {
      return '<div class="lg9-row"><b>' + memEmoji(x.by) + ' ' + esc(memName(x.by)) + '</b> <span>' + esc(x.action) + '</span>' +
        (x.detail ? '<small>' + esc(x.detail) + '</small>' : '') +
        '<span class="at">' + (new Date(x.at).getMonth() + 1) + '/' + new Date(x.at).getDate() + ' ' + F.hhmm(x.at) + '</span></div>';
    }).join('') : '<div class="v4-empty">아직 꾸미기 이력이 없어요 — 🪄 홈 꾸미기에서 시작해 보세요</div>';
    if (box.__sig !== html) { box.__sig = html; box.innerHTML = html; }
  }

  /* ============================================================
     ⑪ 미쁠 — 우리 가족 AI 비서 (초록 ㅅ 캐릭터 · 우측 하단 플로팅)
     ============================================================ */
  var chatHist = [];
  var MIPP_GREET = '안녕하세요! 저는 미쁠이에요 💚 기분·일정·용돈·근무표까지 포털에 기록된 우리 가족 이야기를 보고 답해 드려요. 무엇이든 물어보세요!';
  var FAM_CTX = '너는 우리 가족의 AI 비서 "미쁠"이야. 초록색 ㅅ자 모양의 다정한 마스코트이고, 가족 모두 너를 미쁠이라고 불러. ' +
    '한국어로 다정하고 간결하게(보통 2~4문장) 답하고, 가족이 서로 아끼고 재미있게 지내도록 도와줘. ' +
    '아래에 [지금]·[가족 특징]·[가족별 기록]·[일정] 같은 우리가족포털 실시간 기록이 함께 주어지면 그것을 근거로 답해. ' +
    '포털에 실제로 있는 값(이름·기분·날짜·금액·근무표)은 그대로 인용하고, 기록이 없는 항목은 지어내지 말고 "아직 포털에 기록이 없어요"라고 솔직히 말해. ' +
    '추측해서 답할 때는 "제 짐작으로는"이라고 밝혀. ' +
    '인사나 자기소개 없이 질문에 바로 답하고, 이모지는 2개 이하로 써.';

  /* ============================================================
     ⑪-2 실시간 가족 데이터 문맥 (buildLiveFamContext)
     - 미쁠에게 물을 때마다 '지금 이 순간'의 가족 DB(DOC)를 다시 읽어 요약한다
       (기분·상태·위치·목표·수면·용돈·상벌점·좋아하는 것·위시·펫·일정·근무표·할일·공지·채팅·XP)
     - 목록은 최신 N건만 넣고 나머지는 "외 N건"으로 줄여 토큰을 아낀다
     - 화면에 보이는 값을 그대로 옮겨 적는다(가공·추측 없음)
     ============================================================ */
  var LIVE_LIM = { cal: 15, pastCal: 3, todo: 10, chat: 5, notice: 4, money: 4, wish: 8, cheer: 3, plan: 4, shift: 14 };

  function clipTxt(s, n) {
    var t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    return t.length > n ? t.slice(0, n) + '…' : t;
  }
  function liveStamp(ts) {
    if (!ts) return '';
    var x = new Date(ts), t = new Date();
    if (x.toDateString() === t.toDateString()) return '오늘 ' + F.hhmm(ts);
    if (x.toDateString() === new Date(t.getTime() - 86400000).toDateString()) return '어제 ' + F.hhmm(ts);
    return (x.getMonth() + 1) + '/' + x.getDate() + ' ' + F.hhmm(ts);
  }
  function wonNum(n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; }
  function liveList(node) {
    var out = [];
    Object.keys(node || {}).forEach(function (k) {
      var it = node[k];
      if (it && typeof it === 'object' && !it.del) out.push(it);
    });
    return out;
  }
  function dayMs(ds) {
    var p = String(ds || '').slice(0, 10).split('-');
    if (p.length < 3) return NaN;
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).getTime();
  }
  function wdKo(dt) { return ['일', '월', '화', '수', '목', '금', '토'][dt.getDay()]; }
  function mdKo(dt) { return (dt.getMonth() + 1) + '/' + dt.getDate() + '(' + wdKo(dt) + ')'; }
  function liveStatusKo(st) {
    switch (st && st.s) {
      case 'home': return '🏠 집에 있어요';
      case 'depart': return '🚗 출발했어요';
      case 'soon': return '🚙 곧 도착해요';
      case 'eta': return '⏰ ' + (st.eta || '') + ' 도착 예정';
      case 'late': return '🌙 오늘은 늦어요';
      case 'out': return '👋 외출 중이에요';
      default: return '';
    }
  }
  /* 생일까지 남은 날 — 포털 디데이와 같은 기준(월·일)으로 센다 */
  function birthLeft(ds) {
    var p = String(ds || '').split('-');
    if (p.length < 3) return null;
    var t = new Date(); t.setHours(0, 0, 0, 0);
    var d0 = new Date(t.getFullYear(), Number(p[1]) - 1, Number(p[2]));
    if (d0.getTime() < t.getTime()) d0 = new Date(t.getFullYear() + 1, Number(p[1]) - 1, Number(p[2]));
    return Math.round((d0.getTime() - t.getTime()) / 86400000);
  }
  function liveMoney(v, id) {
    var days = (v.moneyD || {})[id] || {}, bal = 0, got = 0, spent = 0, items = [];
    Object.keys(days).forEach(function (k) {
      ((days[k] && days[k].items) || []).forEach(function (it) {
        var amt = Number(it.amt || 0);
        if (it.k === 'got') { bal += amt; got += amt; } else { bal -= amt; spent += amt; }
        items.push({ d: k, it: it });
      });
    });
    items.sort(function (a, b) { return (b.it.at || 0) - (a.it.at || 0); });
    return { bal: bal, got: got, spent: spent, items: items };
  }
  function liveXp(D) {
    var v4n = (D && D.v4) || {};
    var all = liveList(v4n.cal).map(function (it) { return it; })
      .concat(liveList(v4n.todos).map(function (it) { return it; }));
    var total = 0, doneN = 0, openN = 0;
    all.forEach(function (it) {
      var st = it.st || (it.done ? 'done' : 'plan');
      if (it.st && (it.at || 0) > (it.stAt || 0)) st = it.done ? 'done' : 'plan';
      if (st === 'done') {
        total += (it.imp === 'high' ? 30 : (it.imp === 'low' ? 10 : 20));
        doneN++;
      } else if (st === 'plan' || st === 'post') openN++;
    });
    return { total: total, lv: 1 + Math.floor(total / 100), doneN: doneN, openN: openN };
  }

  /* V23 단일 상벌점 장부(DOC.v23sb)에서 이번 달 아이별 총점 — 1점 = 1,000원 */
  function v23sbMonthKey() {
    var x = new Date();
    return x.getFullYear() + '-' + (x.getMonth() + 1 < 10 ? '0' : '') + (x.getMonth() + 1);
  }
  function v23sbTotals(D) {
    var s = (D && D.v23sb) || {};
    var counts = (s.counts || {})[v23sbMonthKey()] || {};
    var out = {};
    Object.keys(s.items || {}).forEach(function (id) {
      var it = s.items[id];
      if (!it || it.del || !String(it.title || '').trim()) return;
      var n = Math.abs(Number(it.pts)) || 1;
      var pts = it.kind === 'minus' ? -n : n;
      Object.keys(counts).forEach(function (kid) {
        var c = Number((counts[kid] || {})[id]) || 0;
        if (c > 0) out[kid] = (out[kid] || 0) + pts * c;
      });
    });
    return out;
  }

  function buildLiveFamContext() {
    var D = d(), v = V9();
    if (!D || !v) return '';
    var mine = me();
    var ms = F.members() || [];
    var nd = new Date();
    var today0 = new Date(); today0.setHours(0, 0, 0, 0);
    var L = [];

    /* 1) 지금 */
    L.push('[지금] ' + nd.getFullYear() + '년 ' + (nd.getMonth() + 1) + '월 ' + nd.getDate() + '일(' + wdKo(nd) + ') ' + F.hhmm(nd.getTime()) + ' · ' +
      (mine ? '이 대화를 쓰는 사람: ' + (mine.emoji || '') + ' ' + mine.name + '(' + (mine.role || '가족') + ')' : '로그인 정보 없음'));

    /* 2) 가족 특징(직업·학년·생일·디데이) */
    var suDows = (v.commute && v.commute.su && v.commute.su.dows) || [1, 3];
    var vac = !!(v.schoolMode && v.schoolMode.vacation);
    var feat = ms.map(function (m) {
      var f = [];
      var nm = String(m.name || '');
      if (m.role === '아빠') { if (shiftCfg().anchor) f.push('교대근무'); }
      else if (m.role === '엄마') {
        var dn = (suDows || []).slice().sort().map(function (i) { return ['일', '월', '화', '수', '목', '금', '토'][i]; }).join('·');
        f.push('출근 요일 ' + (dn || '미지정'));
      } else if (gradeOf(m.id)) f.push(gradeOf(m.id) + (vac ? ' · 지금 방학' : ' · 등교 중'));
      if (birthOf(m.id)) {
        f.push(birthOf(m.id).replace(/-/g, '.') + '생');
        var bl = birthLeft(birthOf(m.id));
        if (bl != null) f.push('생일 ' + (bl === 0 ? '오늘' : 'D-' + bl));
      }
      if (!f.length) f.push(m.role || '가족');
      return (m.emoji || '🧑') + ' ' + nm + '(' + (m.role || '가족') + '): ' + f.join(' · ');
    }).join(' / ');
    if (feat) L.push('[가족 특징] ' + feat);
    var dds = [];
    Object.keys(v.ddays || {}).forEach(function (k) {
      var it = v.ddays[k];
      if (!it || it.del || !it.d) return;
      var left = birthLeft(it.d);
      if (left != null) dds.push(clipTxt(it.t, 20) + ' D-' + left);
    });
    if (dds.length) L.push('[가족 디데이] ' + dds.slice(0, 6).join(' · '));

    /* 3) 가족별 기록 — 상벌점은 V23 단일 장부(DOC.v23sb)의 이번 달 점수만 본다.
       구버전 DOC.v9.sb 는 화면·요약 어디에도 쓰지 않는다(데이터만 보존). */
    var sbTot = v23sbTotals(D);
    var wishes = liveList(v.wish);
    var rows = [];
    ms.forEach(function (m) {
      var p = [];
      var mo = (v.mood || {})[m.id];
      if (mo && mo.e) p.push('기분 ' + mo.e + (mo.t ? ' ' + clipTxt(mo.t, 14) : '') + (mo.note ? ' "' + clipTxt(mo.note, 24) + '"' : '') + ' (' + liveStamp(mo.at) + ')');
      else p.push('기분 기록 없음');
      var st = (D.status || {})[m.id];
      var stk = liveStatusKo(st);
      if (stk) p.push('상태 ' + stk + (st.memo ? ' "' + clipTxt(st.memo, 24) + '"' : '') + ' (' + liveStamp(st.at) + ')');
      var lv = (D.live || {})[m.id];
      if (lv && lv.at) {
        p.push('위치 ' + clipTxt(lv.addr || (Number(lv.lat).toFixed(4) + ',' + Number(lv.lon).toFixed(4)), 40) + ' (' + liveStamp(lv.at) + ((Date.now() - lv.at) > 6 * 3600000 ? ' · 오래된 위치' : '') + ')');
      }
      var g = (v.goals || {})[m.id];
      if (g && (g.week || g.month || g.dream)) {
        var gh = ['주 ' + (clipTxt(g.week, 24) || '-'), '월 ' + (clipTxt(g.month, 24) || '-'), '꿈 ' + (clipTxt(g.dream, 16) || '-')];
        p.push('목표 ' + gh.join(' · '));
      }
      var sl = (v.sleep || {})[m.id];
      if (sl) {
        var ss = computeSleep(sl, sl.wakeAt);
        if (ss) p.push('수면 ' + ss.hours + '시간·피로 ' + ss.fatigue + '%·에너지 ' + ss.energy + '%');
        else if (sl.bedAt && !sl.wakeAt) p.push('지금 자는 중');
      }
      var mn = liveMoney(v, m.id);
      if (mn.items.length) {
        var rm = mn.items.slice(0, 2).map(function (x) { return x.d.slice(5).replace('-', '/') + ' ' + (x.it.k === 'got' ? '+' : '-') + wonNum(x.it.amt) + (x.it.t ? '(' + clipTxt(x.it.t, 10) + ')' : ''); }).join(', ');
        p.push('용돈 잔액 ' + wonNum(mn.bal) + ' · 최근 ' + rm);
      } else p.push('용돈 기록 없음');
      if (sbTot[m.id] != null) {
        var sbBase = (((D.v23sb || {}).baseAllowance || {})[m.id] || 0);
        p.push('상벌점 ' + (sbTot[m.id] > 0 ? '+' : '') + sbTot[m.id] + '점(이번 달) · 다음 달 용돈 ' +
          (sbTot[m.id] * 1000 === 0 ? '변동 없음' : (sbTot[m.id] > 0 ? '+' : '-') + wonNum(Math.abs(sbTot[m.id] * 1000))) +
          (Number(sbBase) > 0 ? ' · 기본 ' + wonNum(sbBase) + ' → 예상 ' + wonNum(Math.max(0, Number(sbBase) + sbTot[m.id] * 1000)) : ''));
      }
      var lk = ((D.v4 && D.v4.like) || {})[m.id];
      if (lk && (lk.food || lk.hobby || lk.interest)) {
        var lks = [];
        if (lk.food) lks.push('음식 ' + clipTxt(lk.food, 16));
        if (lk.hobby) lks.push('취미 ' + clipTxt(lk.hobby, 16));
        if (lk.interest) lks.push('관심 ' + clipTxt(lk.interest, 16));
        p.push('좋아하는 것 ' + lks.join(' · '));
      }
      var myW = wishes.filter(function (w) { return w.by === m.id; });
      if (myW.length) {
        var ws = myW.slice(0, 4).map(function (w) {
          return clipTxt(w.name, 18) + (w.price ? ' ' + clipTxt(w.price, 10) : '') + (w.got ? '(받음)' : '');
        });
        p.push('갖고 싶은 것 ' + ws.join(', ') + (myW.length > 4 ? ' 외 ' + (myW.length - 4) + '개' : ''));
      }
      var tm = (v.tama || {})[m.id];
      if (tm) p.push('펫 ' + clipTxt(tm.name || '이름 없음', 10) + '(Lv.' + (tm.lv || 1) + '·배부름 ' + (tm.full || 0) + '·행복 ' + (tm.happy || 0) + '·에너지 ' + (tm.energy || 0) + ')');
      rows.push('- ' + (m.emoji || '🧑') + ' ' + m.name + ': ' + p.join(' | '));
    });
    if (rows.length) L.push('[가족별 기록]\n' + rows.join('\n'));

    /* 4) 일정(오늘~14일) + 지난 미완료 */
    var cal = liveList((D.v4 && D.v4.cal) || {});
    var t0 = today0.getTime(), tEnd = t0 + 14 * 86400000;
    var byDay = {}, dayOrder = [], past = [];
    cal.forEach(function (it) {
      var msDay = dayMs(it.d);
      if (isNaN(msDay)) return;
      var done = it.st ? it.st === 'done' : !!it.done;
      if (it.st && (it.at || 0) > (it.stAt || 0)) done = !!it.done;
      var one = clipTxt(it.t, 40) + (it.time ? ' ' + it.time : '') + ' (' + (memName(it.by) || '가족') + ')' + (it.st === 'cancel' ? '[취소]' : (done ? '[완료]' : '')) + (it.memo ? ' {' + clipTxt(it.memo, 20) + '}' : '');
      if (msDay >= t0 && msDay < tEnd) {
        var key = ymd(msDay);
        if (!byDay[key]) { byDay[key] = []; dayOrder.push(key); }
        byDay[key].push(one);
      } else if (msDay < t0 && !done && past.length < LIVE_LIM.pastCal) {
        past.push(ymd(msDay).slice(5).replace('-', '/') + ' ' + one);
      }
    });
    dayOrder.sort();
    var calLines = [];
    var showed = 0;
    dayOrder.forEach(function (key) {
      if (showed >= LIVE_LIM.cal) return;
      var dt = new Date(dayMs(key));
      var list = byDay[key];
      var use = list.slice(0, Math.max(1, LIVE_LIM.cal - showed));
      showed += use.length;
      calLines.push(mdKo(dt) + ' ' + use.join(' / ') + (list.length > use.length ? moreStr(list.length - use.length) : ''));
    });
    if (calLines.length) L.push('[일정 · 오늘부터 14일]\n' + calLines.join('\n'));
    else L.push('[일정 · 오늘부터 14일] 달력에 기록된 일정이 없어요');
    if (past.length) L.push('[지난 미완료 일정] ' + past.join(' / '));
    var plans = liveList(D.plans).filter(function (p) { return p.when; }).sort(function (a, b) { return (a.when || 0) - (b.when || 0); }).slice(0, LIVE_LIM.plan);
    if (plans.length) {
      L.push('[가족 약속] ' + plans.map(function (p) {
        return (p.what || '약속') + (p.where ? ' @' + clipTxt(p.where, 24) : '') + ' ' + liveStamp(p.when) + ' (' + memName(p.by) + ')';
      }).join(' / '));
    }

    /* 5) 교대근무·출근·등교(오늘~14일) */
    var shiftBits = [];
    for (var i = 0; i < LIVE_LIM.shift; i++) {
      var dt2 = new Date(t0 + i * 86400000);
      var sh = shiftOf(dt2);
      var bits = [];
      if (!sh.unknown) bits.push('아빠 ' + (sh.label || (sh.isWork ? '근무' : '휴식')));
      if ((suDows || []).indexOf(dt2.getDay()) >= 0) bits.push('엄마 출근');
      var dow = dt2.getDay();
      if (dow >= 1 && dow <= 5) bits.push(vac ? '아이들 방학' : '아이들 등교');
      shiftBits.push(mdKo(dt2) + ' ' + (bits.join('·') || '기록 없음'));
    }
    L.push('[근무·출근·등교] ' + shiftBits.join(' | '));

    /* 6) 미완료 할일 */
    var todos = liveList((D.v4 && D.v4.todos) || {}).filter(function (it) { return !it.done; })
      .sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    if (todos.length) {
      var tl = todos.slice(0, LIVE_LIM.todo).map(function (it) { return clipTxt(it.t, 40) + '(' + memName(it.by) + ')'; });
      L.push('[미완료 할일 ' + todos.length + '건] ' + tl.join(' / ') + (todos.length > tl.length ? ' 외 ' + (todos.length - tl.length) + '건' : ''));
    } else L.push('[미완료 할일] 없음');

    /* 7) 공지·채팅·응원 */
    var notices = liveList(D.notices).filter(function (n) { return String(n.text || '').trim(); })
      .sort(function (a, b) { return ((b.pin ? 1 : 0) - (a.pin ? 1 : 0)) || ((b.at || 0) - (a.at || 0)); });
    if (notices.length) {
      L.push('[가족 공지] ' + notices.slice(0, LIVE_LIM.notice).map(function (n) {
        return (n.pin ? '📌' : '📢') + memName(n.by) + ': ' + clipTxt(n.text, 70) + ' (' + liveStamp(n.at) + ')';
      }).join(' / '));
    }
    var chats = liveList(D.chat).filter(function (c) { return String(c.text || '').trim(); })
      .sort(function (a, b) { return (b.at || 0) - (a.at || 0); }).slice(0, LIVE_LIM.chat).reverse();
    if (chats.length) {
      L.push('[최근 가족 채팅] ' + chats.map(function (c) {
        return memName(c.by) + ': ' + clipTxt(c.text, 60) + ' (' + liveStamp(c.at) + ')';
      }).join(' / '));
    }
    var cheers = liveList(D.cheer).filter(function (c) { return String(c.text || '').trim(); })
      .sort(function (a, b) { return (b.at || 0) - (a.at || 0); }).slice(0, LIVE_LIM.cheer);
    if (cheers.length) {
      L.push('[가족 응원 한마디] ' + cheers.map(function (c) { return memName(c.by) + ': ' + clipTxt(c.text, 50); }).join(' / '));
    }

    /* 8) 가족 XP · 기록량 */
    var xp = liveXp(D);
    L.push('[가족 경험치] 완료 ' + xp.doneN + '건 · 약 ' + xp.total + 'XP · Lv.' + xp.lv + ' · 진행 중 ' + xp.openN + '건' +
      ' | 위시 ' + wishes.length + '개 · 사진 ' + liveList(D.photos).length + '장 · 일기 ' + liveList(D.diary).length + '편');

    /* 9) 답변 지침 */
    L.push('[답변 지침] 위 기록에 있는 값은 이름·날짜·시간·금액·기분 표현 그대로 구체적으로 인용해 답해. ' +
      '기록이 없는 항목은 "아직 포털에 기록이 없어요"라고 말하고 절대 지어내지 마. ' +
      '날짜·요일·남은 날짜는 [지금]과 [근무·출근·등교]를 기준으로 계산해. ' +
      '가족끼리 서로 챙길 수 있게, 필요하면 한 가지 행동을 다정하게 제안해.');

    return L.join('\n');
  }
  function moreStr(n) { return ' 외 ' + n + '건'; }

  /* 미쁠 실제 얼굴: 흰 원 안의 동글동글한 연두 캐릭터 (family/mippeul-avatar.png)
     — 예전에 그려 넣던 ㅅ 모양 SVG 는 실제 미쁠과 달라서 그림 파일로 바꿨다. */
  var MIPP_FACE = './mippeul-avatar.png?v=10';
  function mippeulImg(size, cls) {
    var s = size || 34;
    return '<img class="' + (cls || 'f9-face') + '" src="' + MIPP_FACE + '" width="' + s + '" height="' + s +
      '" alt="미쁠" draggable="false">';
  }
  function mippeulSVG(size) { return mippeulImg(size); }
  function mippeulAvatar(size) {
    return '<span class="f9-av" style="width:' + (size || 22) + 'px;height:' + (size || 22) + 'px">' + mippeulSVG((size || 22) - 3) + '</span>';
  }

  function robotBtn() {
    if ($('f9robot')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.id = 'f9robot';
    b.setAttribute('aria-label', '미쁠 AI 도우미');
    b.title = '미쁠 — 우리 가족 AI 비서';
    b.innerHTML = mippeulSVG(38);
    document.body.appendChild(b);
    b.addEventListener('click', robotClick);
  }
  function robotClick() { openChat(); }
  function openChat() {
    if ($('f9chat')) {
      $('f9chat').classList.remove('hidden');
      var old = $('f9chatIn');
      if (old) old.focus();
      return;
    }
    var wrap = document.createElement('div');
    wrap.id = 'f9chat';
    wrap.innerHTML = '<div class="f9chat-head">' +
        '<span class="f9chat-av">' + mippeulSVG(21) + '</span>' +
        '<span class="f9chat-title">미쁠<small>우리 가족 AI 비서</small></span>' +
        '<button type="button" class="f9h" id="f9chatKey" title="키 설정" aria-label="키 설정">🔑</button>' +
        '<button type="button" class="f9h" id="f9chatNew" title="새 대화" aria-label="새 대화">🧹</button>' +
        '<button type="button" class="f9h" id="f9chatX" title="닫기" aria-label="닫기">✕</button>' +
      '</div>' +
      '<div class="f9chat-body" id="f9chatBody"></div>' +
      '<div class="f9chat-foot"><input id="f9chatIn" placeholder="미쁠에게 무엇이든 물어보세요…" autocomplete="off"><button type="button" id="f9chatGo">보내기</button></div>';
    document.body.appendChild(wrap);
    $('f9chatX').addEventListener('click', function () { wrap.classList.add('hidden'); });
    $('f9chatKey').addEventListener('click', function () {
      if (!global.FAM9AI) { toast('미쁠 모듈을 불러오지 못했어요 — 새로고침해 주세요'); return; }
      global.FAM9AI.keySheet('미쁠 AI 키 설정', '미쁠이 대답하려면 Gemini 키가 필요해요. 키는 이 기기에만 저장되고 가족에게 공유되지 않아요.', function () {
        pushMsg('ai', '키를 저장했어요. 이제 무엇이든 물어보세요! 💚');
      });
    });
    $('f9chatNew').addEventListener('click', function () {
      chatHist = [];
      var body = $('f9chatBody');
      if (body) body.innerHTML = '';
      pushMsg('ai', MIPP_GREET);
      toast('새 대화를 시작했어요 🧹');
    });

    var send = function () {
      var inp = $('f9chatIn');
      var q = (inp.value || '').trim();
      if (!q) return;
      if (!global.FAM9AI) { pushError('미쁠 모듈을 불러오지 못했어요. 페이지를 새로고침해 주세요.'); return; }
      inp.value = '';
      pushMsg('me', q);
      var thinking = pushMsg('ai', '생각 중…');
      var hist = chatHist.map(function (h) { return (h.r === 'me' ? '가족: ' : '미쁠: ') + h.t; }).join('\n');
      var live = '';
      try { live = buildLiveFamContext(); } catch (err) { live = ''; }
      global.FAM9AI.ask(
        (live ? live + '\n\n' : '') + (hist ? '대화 기록:\n' + hist + '\n' : '') + '가족: ' + q,
        { system: FAM_CTX }
      )
        .then(function (txt) {
          chatHist.push({ r: 'me', t: q }, { r: 'ai', t: txt });
          if (chatHist.length > 12) chatHist = chatHist.slice(-12);
          if (thinking && thinking.parentNode) thinking.parentNode.removeChild(thinking);
          pushMsg('ai', txt);
        })
        .catch(function (err) {
          if (thinking && thinking.parentNode) thinking.parentNode.removeChild(thinking);
          var msg = (err && (err.friendly || err.message)) || '지금은 답을 못 받았어요.';
          pushError(msg);
        });
    };
    $('f9chatGo').addEventListener('click', send);
    $('f9chatIn').addEventListener('keydown', function (e) { if (e.key === 'Enter') send(); });

    pushMsg('ai', MIPP_GREET);
    if (!global.FAM9AI || !global.FAM9AI.key()) {
      pushError('아직 Gemini 키가 없어서 대화를 못 해요. 키를 한 번만 넣어 주시면 바로 시작할 수 있어요.');
    }
  }
  function pushMsg(who, t) {
    var body = $('f9chatBody');
    if (!body) return null;
    var row = document.createElement('div');
    row.className = 'f9-row ' + who;
    if (who === 'ai') row.innerHTML = mippeulAvatar(22);
    var div = document.createElement('div');
    div.className = 'f9-msg ' + who;
    div.textContent = t;
    row.appendChild(div);
    body.appendChild(row);
    body.scrollTop = body.scrollHeight;
    return row;
  }
  /* 오류는 원인을 그대로 보여 주고, 바로 키 설정을 열 수 있게 한다 */
  function pushError(msg) {
    var body = $('f9chatBody');
    if (!body) return null;
    var row = document.createElement('div');
    row.className = 'f9-row ai';
    row.innerHTML = mippeulAvatar(22);
    var div = document.createElement('div');
    div.className = 'f9-msg ai err';
    var p = document.createElement('div');
    p.textContent = msg;
    div.appendChild(p);
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'f9-err-btn';
    b.textContent = '🔑 키 설정 열기';
    b.addEventListener('click', function () {
      if (!global.FAM9AI) { toast('미쁠 모듈을 불러오지 못했어요 — 새로고침해 주세요'); return; }
      global.FAM9AI.keySheet('미쁠 AI 키 설정', '키를 넣으면 미쁠이 다시 대답할 수 있어요. 키는 이 기기에만 저장돼요.', function () {
        pushMsg('ai', '키를 저장했어요. 다시 물어봐 주세요! 💚');
      });
    });
    div.appendChild(b);
    row.appendChild(div);
    body.appendChild(row);
    body.scrollTop = body.scrollHeight;
    return row;
  }

  /* ============================================================
     ⑫ 가족 상벌점 제도 (상호 부여 · 근거 사진 건의 · 용돈 연동 · 통계 · 조언)
     DOC.v9.sb = { cat:{id:{t,pts,kind,del,at}}, rec:{id:{from,to,cat,pts,note,img,st,ymd,at,done:{amt}}}, advice:{text,at,ymd} }
     ============================================================ */
  var SB_DEFAULTS = [
    { t: '공부·숙제 스스로 하기', pts: 10, kind: 'plus' },
    { t: '집안일 돕기', pts: 10, kind: 'plus' },
    { t: '동생/형 챙겨 주기', pts: 10, kind: 'plus' },
    { t: '정리정돈 잘하기', pts: 5, kind: 'plus' },
    { t: '예의 바른 말하기', pts: 5, kind: 'plus' },
    { t: '운동·일찍 자기', pts: 5, kind: 'plus' },
    { t: '약속·귀가 시간 어김', pts: -10, kind: 'minus' },
    { t: '스마트폰 과사용', pts: -10, kind: 'minus' },
    { t: '정리 안 하기', pts: -5, kind: 'minus' },
    { t: '다툼·거친 말', pts: -10, kind: 'minus' },
    { t: '숙제 미루기', pts: -5, kind: 'minus' }
  ];
  function sbOf() {
    var v = V9();
    if (!v) return null;
    if (!v.sb || !v.sb.cat) {
      v.sb = { cat: {}, rec: {}, advice: null };
      SB_DEFAULTS.forEach(function (x, i) {
        v.sb.cat['sb' + i] = { t: x.t, pts: x.pts, kind: x.kind, at: now() };
      });
      save();
    }
    if (!v.sb.rec) v.sb.rec = {};
    return v.sb;
  }
  function isKid() {
    var m = me();
    return m && (m.role === '첫째아들' || m.role === '둘째아들' || m.role === '아들');
  }
  function isParent() {
    var m = me();
    return m && (m.role === '아빠' || m.role === '엄마');
  }
  function sbTotals(sb) {
    var t = {};
    Object.keys(sb.rec).forEach(function (k) {
      var r = sb.rec[k];
      if (!r || r.del || r.st !== 'ok') return;
      t[r.to] = (t[r.to] || 0) + (r.pts || 0);
    });
    return t;
  }
  function sbRows(sb, filter) {
    return Object.keys(sb.rec).map(function (k) { sb.rec[k]._id = k; return sb.rec[k]; })
      .filter(function (r) { return r && !r.del && (!filter || filter(r)); })
      .sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  }
  function catName(sb, id) { var c = sb.cat[id]; return c ? c.t : (id || ''); }
  function renderSb() {
    var v = V9(), box = $('v9SbBody');
    if (!v || !box) return;
    var sb = sbOf();
    var tot = sbTotals(sb);
    var ms = F.members();
    var pending = sbRows(sb, function (r) { return r.st === 'pending'; });
    var html =
      /* 점수판 */
      '<div class="sb9-scores">' + ms.map(function (m) {
        var t = tot[m.id] || 0;
        var pos = Math.max(0, t), neg = Math.max(0, -t);
        var all = sbRows(sb, function (r) { return r.to === m.id && r.st === 'ok'; });
        var plus = all.filter(function (r) { return r.pts > 0; }).length;
        var minus = all.filter(function (r) { return r.pts < 0; }).length;
        var pct = (plus + minus) ? Math.round(plus / (plus + minus) * 100) : 100;
        return '<div class="sb9-me' + (me() && m.id === me().id ? ' me' : '') + '">' +
          '<b>' + (m.emoji || '🧑') + ' ' + esc(m.name) + '</b>' +
          '<span class="pt' + (t < 0 ? ' neg' : '') + '">' + (t > 0 ? '+' : '') + t + '점</span>' +
          '<span class="ratio">👍' + plus + ' 👎' + minus + '</span>' +
          '<div class="sb9-bar"><i style="width:' + pct + '%"></i></div>' +
          '</div>';
      }).join('') + '</div>' +
      /* 버튼 */
      '<div class="sb9-acts">' +
      (isParent() ? '<button type="button" class="btn soft" id="sb9Give" style="padding:9px 12px;font-size:12.5px">🏅 상점·벌점 주기</button>' : '') +
      '<button type="button" class="btn soft" id="sb9Suggest" style="padding:9px 12px;font-size:12.5px">🙋 잘한 일 건의 올리기</button>' +
      '<button type="button" class="btn ghost" id="sb9Cat" style="padding:9px 12px;font-size:12.5px">⚙️ 항목 편집</button>' +
      '</div>' +
      /* 건의(승인 대기) */
      (pending.length ? '<div class="sb9-pend"><div class="sb9-h">📮 건의 ' + pending.length + '건' + (isParent() ? ' — 사진을 확인하고 승인하세요' : ' — 엄마·아빠 확인 중') + '</div>' +
        pending.slice(0, 6).map(function (r) {
          return '<div class="sb9-pend-row">' +
            (r.img && r.img.thumb ? '<img src="' + r.img.thumb + '" alt="근거 사진" data-sb9img="' + r._id + '">' : '🙋') +
            '<div class="tx"><b>' + esc(memName(r.from)) + ' → ' + esc(memName(r.to)) + '</b>' +
            '<small>' + esc(r.note || catName(sb, r.cat)) + ' (' + (r.pts > 0 ? '+' : '') + r.pts + '점 신청)</small></div>' +
            (isParent() ? '<span class="ops"><button type="button" class="ok" data-sb9ok="' + r._id + '">✅ 승인</button><button type="button" class="no" data-sb9no="' + r._id + '">반려</button></span>' : '<span class="wait">대기 중</span>') +
            '</div>';
        }).join('') + '</div>' : '') +
      /* 최근 내역 */
      '<div class="sb9-h">📜 최근 상벌점 내역</div>' +
      (function () {
        var rows = sbRows(sb, function (r) { return r.st === 'ok'; }).slice(0, 6);
        if (!rows.length) return '<div class="v4-empty">아직 기록이 없어요 — 잘한 일을 서로 알려 주세요!</div>';
        return rows.map(function (r) {
          return '<div class="sb9-row"><span class="ic">' + (r.pts > 0 ? '🏅' : '⚠️') + '</span>' +
            '<span class="tx"><b>' + esc(memName(r.to)) + '</b> · ' + esc(catName(sb, r.cat)) + (r.note ? '<small>' + esc(r.note) + '</small>' : '') + '</span>' +
            '<span class="who">' + esc(memName(r.from)) + '</span>' +
            '<span class="pt">' + (r.pts > 0 ? '+' : '') + r.pts + '</span></div>';
        }).join('');
      })() +
      (sbRows(sb, function (r) { return r.st === 'ok'; }).length > 6 ? '<button type="button" class="btn ghost" id="sb9All" style="margin-top:6px;padding:9px 12px;font-size:12px">📜 전체 이력 보기</button>' : '') +
      /* 미쁠 조언 */
      '<div class="sb9-adv"><div class="sb9-h">💡 미쁠의 맞춤 조언</div>' +
      '<div id="sb9AdvTxt">' + esc(sb.advice && sb.advice.text || sbRuleAdvice(sb)) + '</div>' +
      '<button type="button" class="btn ghost" id="sb9AiAdv" style="margin-top:7px;padding:8px 12px;font-size:12px">💚 미쁠에게 맞춤 조언 받기' + (global.FAM9AI && global.FAM9AI.key() ? '' : ' (키 등록 필요)') + '</button></div>';
    if (box.__sig !== html) { box.__sig = html; box.innerHTML = html; }
  }
  function sbRuleAdvice(sb) {
    var rows = sbRows(sb, function (r) { return r.st === 'ok' && r.pts < 0; });
    if (!rows.length) return '아직 벌점 기록이 없어요! 지금처럼 서로 잘한 일을 챙겨 주면 됩니다. 👍';
    var cnt = {};
    rows.forEach(function (r) { cnt[r.cat] = (cnt[r.cat] || 0) + 1; });
    var topId = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; })[0];
    var topN = cnt[topId];
    var TIP = {
      '스마트폰 과사용': '스마트폰 사용 시간을 정해 두고, 끝나고 나서 방금 한 재미있는 일 한 가지를 가족에게 이야기해 보면 어떨까요?',
      '숙제 미루기': '숙제는 "조금만" 정하고 바로 시작하는 5분 규칙이 효과가 있어요. 시작하면 의외로 재미있어지거든요!',
      '정리 안 하기': '자기 전에 3분 타이머를 켜고 딱 3분만 정리해 보세요. 내일 아침이 훨씬 기분 좋아져요.',
      '다툼·거친 말': '화가 날 때는 한 걸음 물러나 물 한 잔 마시고 이야기해 보세요. 서로 아끼는 마음은 그대로예요.',
      '약속·귀가 시간 어김': '휴대폰 알림을 약속 15분 전에 맞춰 두고, 늦을 것 같으면 미리 알려 주는 습관을 만들어 봐요.'
    };
    return '최근 ' + esc(catName(sb, topId)) + '을(를) ' + topN + '번 반복했어요. ' + (TIP[catName(sb, topId)] || '같은 실수가 반복되면 가족과 함께 대책을 정해 보세요. 잘한 일도 꾸준히 챙겨 주면 상점이 쑥쑥 쌓여요!');
  }
  function sbGiveSheet(kind0) {
    var sb = sbOf();
    var kind = kind0 === 'minus' ? 'minus' : 'plus';
    function catsOf(k) {
      return Object.keys(sb.cat).map(function (x) { sb.cat[x]._id = x; return sb.cat[x]; })
        .filter(function (c) { return !c.del && c.kind === k; })
        .sort(function (a, b) { return b.pts - a.pts; });
    }
    var others = F.members().filter(function (m) { return me() && m.id !== me().id; });
    function optsOf(k) {
      var cs = catsOf(k);
      if (!cs.length) return '<option value="">(항목 없음 — ⚙️ 항목 편집에서 추가)</option>';
      return cs.map(function (c) {
        return '<option value="' + c._id + '">' + (c.pts > 0 ? '+' : '') + c.pts + ' · ' + esc(c.t) + '</option>';
      }).join('');
    }
    F.openSheet('<h3>🏅 상점·벌점 주기</h3>' +
      '<div class="sdesc">칭찬은 상점, 약속을 어겼을 때는 벌점으로 남겨요. 준 점수는 가족 모두에게 바로 보여요.</div>' +
      '<div class="seg sb9-kind" id="sb9Kind" style="margin-bottom:10px">' +
      '<button type="button" data-sb9kind="plus" class="' + (kind === 'plus' ? 'on' : '') + '">🏅 상점 주기</button>' +
      '<button type="button" data-sb9kind="minus" class="' + (kind === 'minus' ? 'on' : '') + '">⚠️ 벌점 주기</button>' +
      '</div>' +
      '<div class="form-row"><label>누구에게</label><select class="field" id="sb9To">' +
      others.map(function (m) {
        return '<option value="' + m.id + '">' + m.emoji + ' ' + esc(m.name) + '</option>';
      }).join('') + '</select></div>' +
      '<div class="form-row"><label>항목</label><select class="field" id="sb9CatSel">' + optsOf(kind) + '</select></div>' +
      '<div class="form-row"><label>메모 (선택)</label><input class="field" id="sb9Note" maxlength="60" placeholder="예: 오늘 스스로 수학 숙제 다 했어요"></div>' +
      '<div style="display:flex;gap:8px;margin-top:6px"><button type="button" class="btn ghost" data-sheet-close>취소</button><button type="button" class="btn" id="sb9GiveSave">부여하기</button></div>');
    var sheet = $('sheet');
    if (sheet) {
      sheet.addEventListener('click', function (ev) {
        var k = ev.target.closest('[data-sb9kind]');
        if (!k) return;
        kind = k.getAttribute('data-sb9kind');
        var btns = sheet.querySelectorAll('[data-sb9kind]');
        for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('on', btns[i] === k);
        var sel = $('sb9CatSel');
        if (sel) sel.innerHTML = optsOf(kind);
      });
    }
    $('sb9GiveSave').onclick = function () {
      var toEl = $('sb9To'), catEl = $('sb9CatSel'), noteEl = $('sb9Note');
      var to = toEl ? toEl.value : '', cat = catEl ? catEl.value : '';
      var note = noteEl ? (noteEl.value || '').trim() : '';
      if (!to || !cat) { toast('대상·항목을 골라 주세요'); return; }
      var sb2 = sbOf();
      var c = sb2.cat[cat];
      if (!c) { toast('항목을 다시 골라 주세요'); return; }
      var id = 'r' + now().toString(36) + Math.random().toString(36).slice(2, 4);
      sb2.rec[id] = { from: mid(), to: to, cat: cat, pts: c.pts, note: note, st: 'ok', ymd: todayYmd(), at: now() };
      save();
      logEdit('상벌점 ' + (c.pts > 0 ? '상점' : '벌점') + ' 부여', memName(to) + ' ' + (c.pts > 0 ? '+' : '') + c.pts + '점 · ' + c.t);
      F.closeSheet();
      if ($('v9SbBody')) $('v9SbBody').__sig = null;
      renderSb();
      toast((c.pts > 0 ? '🏅 ' : '⚠️ ') + memName(to) + '님에게 ' + (c.pts > 0 ? '+' : '') + c.pts + '점을 부여했어요');
    };
  }
  function sbSuggestSheet() {
    var sb = sbOf();
    var cats = Object.keys(sb.cat).map(function (k) { sb.cat[k]._id = k; return sb.cat[k]; })
      .filter(function (c) { return !c.del && c.kind === 'plus'; });
    F.openSheet('<h3>🙋 잘한 일 건의 올리기</h3>' +
      '<div class="sdesc">근거 사진과 함께 엄마·아빠에게 올리면, 확인 후 칭찬 승인 + 상점 + (용돈까지) 한 번에 처리돼요!</div>' +
      '<div class="form-row"><label>누구의 잘한 일인가요</label><select class="field" id="sb9SugTo">' +
      F.members().filter(function (m) { return m.role === '첫째아들' || m.role === '둘째아들' || m.role === '아들' || m.role === '딸'; }).map(function (m) {
        return '<option value="' + m.id + '">' + m.emoji + ' ' + esc(m.name) + '</option>';
      }).join('') + '</select></div>' +
      '<div class="form-row"><label>상점 항목</label><select class="field" id="sb9SugCat">' +
      cats.map(function (c) { return '<option value="' + c._id + '">+' + c.pts + ' · ' + esc(c.t) + '</option>'; }).join('') + '</select></div>' +
      '<div class="form-row"><label>어떻게 잘했나요?</label><input class="field" id="sb9SugNote" maxlength="80" placeholder="예: 오늘 방 청소를 스스로 다 했어요!"></div>' +
      '<div class="form-row"><label>근거 사진</label><button type="button" class="btn ghost" id="sb9SugPhoto">📷 사진 찍어 올리기</button><div id="sb9SugPrev" style="margin-top:7px"></div></div>' +
      '<div style="display:flex;gap:8px;margin-top:6px"><button type="button" class="btn ghost" data-sheet-close>취소</button><button type="button" class="btn" id="sb9SugSave">건의 올리기</button></div>');
    var photo = null;
    $('sb9SugPhoto').onclick = function () {
      F.pickImages(function (files) {
        F.saveMedia(files[0]).then(function (m) {
          photo = m;
          $('sb9SugPrev').innerHTML = '<img src="' + m.thumb + '" style="width:100%;border-radius:12px">';
        }).catch(function () { toast('사진을 올리지 못했어요'); });
      }, true);
    };
    $('sb9SugSave').onclick = function () {
      var to = $('sb9SugTo').value, cat = $('sb9SugCat').value, note = ($('sb9SugNote').value || '').trim();
      if (!to || !cat) { toast('대상·항목을 골라 주세요'); return; }
      var sb2 = sbOf();
      var c = sb2.cat[cat];
      var id = 'r' + now().toString(36) + Math.random().toString(36).slice(2, 4);
      sb2.rec[id] = { from: mid(), to: to, cat: cat, pts: c.pts, note: note, img: photo, st: 'pending', ymd: todayYmd(), at: now() };
      save();
      logEdit('잘한 일 건의', memName(to) + ' · ' + c.t + (photo ? ' · 사진 첨부' : ''));
      F.closeSheet();
      $('v9SbBody').__sig = null;
      renderSb();
      toast('📮 건의를 올렸어요 — 근거 사진은 앨범에 계속 남아요');
    };
  }
  function sbApprove(id, withMoney) {
    var sb = sbOf();
    var r = sb.rec[id];
    if (!r || r.st !== 'pending') return;
    if (withMoney) {
      F.openSheet('<h3>💰 승인 + 용돈 즉시 지급</h3>' +
        '<div class="sdesc">' + esc(memName(r.to)) + '의 건의를 승인하고, 용돈기입장에 받은 용돈으로 바로 기록할 금액을 정해요.</div>' +
        '<div class="form-row"><label>지급할 용돈 (원)</label><input class="field" id="sb9MoneyAmt" type="number" inputmode="numeric" value="2000"></div>' +
        '<div style="display:flex;gap:8px;margin-top:6px"><button type="button" class="btn ghost" data-sheet-close>돌아가기</button><button type="button" class="btn" id="sb9MoneyOk">✅ 칭찬 승인 + 지급</button></div>');
      $('sb9MoneyOk').onclick = function () {
        var amt = Math.round(Number($('sb9MoneyAmt').value || 0));
        var v2 = V9();
        var sb2 = sbOf();
        var r2 = sb2.rec[id];
        if (!r2 || r2.st !== 'pending') { F.closeSheet(); toast('이미 처리된 건의예요'); return; }
        r2.st = 'ok';
        r2.done = { amt: amt, by: mid(), at: now() };
        r2.at = now();
        if (amt > 0) {
          var yk = todayYmd();
          if (!v2.moneyD[r2.to]) v2.moneyD[r2.to] = {};
          if (!v2.moneyD[r2.to][yk]) v2.moneyD[r2.to][yk] = { items: [] };
          if (!v2.moneyD[r2.to][yk].items) v2.moneyD[r2.to][yk].items = [];
          v2.moneyD[r2.to][yk].items.push({ k: 'got', amt: amt, t: '🏅 상점 리워드 · ' + catName(sb2, r2.cat), at: now() });
          v2.moneyD[r2.to][yk].at = now();
        }
        save();
        logEdit('건의 승인 + 상점·용돈 지급', memName(r2.to) + ' +' + r2.pts + '점' + (amt ? ' · ' + amt + '원' : ''));
        F.closeSheet();
        $('v9SbBody').__sig = null;
        renderSb();
        toast('🎉 칭찬 승인! +' + r2.pts + '점' + (amt ? ' · ' + amt + '원 지급' : ''));
      };
      return;
    }
    r.st = 'ok';
    r.done = { amt: 0, by: mid(), at: now() };
    r.at = now();
    save();
    logEdit('건의 승인 + 상점 부여', memName(r.to) + ' +' + r.pts + '점');
    $('v9SbBody').__sig = null;
    renderSb();
    toast('🎉 칭찬 승인! +' + r.pts + '점을 부여했어요');
  }
  function sbAllSheet() {
    var sb = sbOf();
    var rows = sbRows(sb, function (r) { return r.st === 'ok'; });
    var groups = {}, order = [];
    rows.forEach(function (r) {
      var yk = r.ymd || todayYmd();
      if (!groups[yk]) { groups[yk] = []; order.push(yk); }
      groups[yk].push(r);
    });
    var html = '<h3>📜 상벌점 전체 이력</h3><div class="sdesc">승인된 상점·벌점 ' + rows.length + '건을 날짜별로 모았어요.</div>';
    if (!rows.length) html += '<div class="v4-empty">아직 기록이 없어요 — 잘한 일을 서로 알려 주세요!</div>';
    order.slice(0, 20).forEach(function (yk) {
      html += '<div class="sb9-h" style="margin-top:10px">' + esc(yk) + '</div>';
      groups[yk].forEach(function (r) {
        html += '<div class="sb9-row"><span class="ic">' + (r.pts > 0 ? '🏅' : '⚠️') + '</span>' +
          '<span class="tx"><b>' + esc(memName(r.to)) + '</b> · ' + esc(catName(sb, r.cat)) + (r.note ? '<small>' + esc(r.note) + '</small>' : '') + '</span>' +
          '<span class="who">' + esc(memName(r.from)) + '</span>' +
          '<span class="pt">' + (r.pts > 0 ? '+' : '') + r.pts + '</span></div>';
      });
    });
    html += '<button type="button" class="btn" data-sheet-close style="margin-top:10px">닫기</button>';
    F.openSheet(html);
  }
  function sbCatSheet() {
    var sb = sbOf();
    var cats = Object.keys(sb.cat).map(function (k) { sb.cat[k]._id = k; return sb.cat[k]; })
      .filter(function (c) { return !c.del; });
    F.openSheet('<h3>⚙️ 상벌점 항목 편집</h3>' +
      '<div class="sdesc">가족 상황에 맞게 항목을 추가·수정·삭제하세요. 점수는 -50~+50까지 가능해요.</div>' +
      '<div id="sb9CatList">' + cats.map(function (c) {
        return '<div class="sb9-catrow"><input class="field" data-sb9ct="' + c._id + '" value="' + esc(c.t) + '" maxlength="24" style="flex:1;margin-bottom:0">' +
          '<input class="field" data-sb9cp="' + c._id + '" type="number" value="' + c.pts + '" style="width:76px;margin-bottom:0">' +
          '<button type="button" class="v4-tag gray" data-sb9cdel="' + c._id + '" style="border:none">✕</button></div>';
      }).join('') + '</div>' +
      '<button type="button" class="btn soft" id="sb9CatAdd" style="margin-top:8px">＋ 항목 추가</button>' +
      '<button type="button" class="btn" id="sb9CatSave" style="margin-top:8px">저장</button>');
    var n = 0;
    $('sb9CatAdd').onclick = function () {
      var div = document.createElement('div');
      div.className = 'sb9-catrow';
      div.innerHTML = '<input class="field" data-sb9ct="new' + n + '" placeholder="새 항목 이름" maxlength="24" style="flex:1;margin-bottom:0">' +
        '<input class="field" data-sb9cp="new' + (n++) + '" type="number" value="5" style="width:76px;margin-bottom:0">' +
        '<button type="button" class="v4-tag gray" data-sb9cdelnew style="border:none">✕</button>';
      div.querySelector('[data-sb9cdelnew]').onclick = function () { div.remove(); };
      $('sb9CatList').appendChild(div);
    };
    $('sb9CatList').addEventListener('click', function (e) {
      var del = e.target.closest('[data-sb9cdel]');
      if (del) { sb.cat[del.getAttribute('data-sb9cdel')].del = 1; del.closest('.sb9-catrow').remove(); }
    });
    $('sb9CatSave').onclick = function () {
      var sb3 = sbOf();
      document.querySelectorAll('#sb9CatList .sb9-catrow').forEach(function (row) {
        var tIn = row.querySelector('[data-sb9ct]'), pIn = row.querySelector('[data-sb9cp]');
        if (!tIn || !pIn) return;
        var id = tIn.getAttribute('data-sb9ct');
        var t = (tIn.value || '').trim();
        var pts = Math.max(-50, Math.min(50, Math.round(Number(pIn.value || 0))));
        if (!t) return;
        if (!sb3.cat[id] || sb3.cat[id].del) {
          var nid = 'c' + now().toString(36) + Math.random().toString(36).slice(2, 4);
          sb3.cat[nid] = { t: t, pts: pts, kind: pts >= 0 ? 'plus' : 'minus', at: now() };
        } else {
          sb3.cat[id].t = t; sb3.cat[id].pts = pts; sb3.cat[id].kind = pts >= 0 ? 'plus' : 'minus'; sb3.cat[id].at = now();
        }
      });
      save();
      logEdit('상벌점 항목 편집', Object.keys(sb.cat).length + '개 항목');
      F.closeSheet();
      $('v9SbBody').__sig = null;
      renderSb();
      toast('상벌점 항목을 저장했어요');
    };
  }
  function wireSb() {
    document.addEventListener('click', function (e) {
      var v = V9();
      if (!v) return;
      var g = e.target.closest('#sb9Give');
      if (g) {
        sbGiveSheet('plus');
        return;
      }
      var sg = e.target.closest('#sb9Suggest');
      if (sg) { sbSuggestSheet(); return; }
      var al = e.target.closest('#sb9All');
      if (al) { sbAllSheet(); return; }
      var ct = e.target.closest('#sb9Cat');
      if (ct) { sbCatSheet(); return; }
      var ok = e.target.closest('[data-sb9ok]');
      if (ok) { sbApprove(ok.getAttribute('data-sb9ok'), true); return; }
      var no = e.target.closest('[data-sb9no]');
      if (no) {
        var r2 = sbOf().rec[no.getAttribute('data-sb9no')];
        if (r2) { r2.st = 'no'; r2.at = now(); save(); $('v9SbBody').__sig = null; renderSb(); toast('반려했어요 — 기록은 남기지 않아요'); }
        return;
      }
      var adv = e.target.closest('#sb9AiAdv');
      if (adv) {
        if (!global.FAM9AI || !global.FAM9AI.key()) { global.FAM9AI.keySheet('미쁠 맞춤 조언', '상벌점 패턴을 보고 미쁠이가 따뜻한 조언을 만들어 줘요.', function () { wireSb(); }); return; }
        var sb2 = sbOf();
        toast('💚 미쁠이 상벌점 패턴을 보는 중…');
        var lines = sbRows(sb2, function (r) { return r.st === 'ok'; }).slice(0, 20).map(function (r) {
          return memName(r.to) + ' · ' + catName(sb2, r.cat) + ' (' + r.pts + '점) — ' + memName(r.from);
        }).join('\n');
        var liveAdv = '';
        try { liveAdv = buildLiveFamContext(); } catch (err) { liveAdv = ''; }
        global.FAM9AI.ask(
          (liveAdv ? liveAdv + '\n\n' : '') +
          '우리 가족 상벌점 기록이야:\n' + (lines || '(아직 기록 없음)') + '\n' +
          '위 기록의 지금 기분·일정·수면까지 살펴서, 반복된 벌점과 잘한 일을 아이들이 상처받지 않게 따뜻한 조언 2~3문장으로 해줘. 이모지 1개 이하. 조언 본문만.'
        ).then(function (txt) {
          var sb3 = sbOf();
          sb3.advice = { text: txt.slice(0, 400), at: now(), ymd: todayYmd() };
          save();
          $('v9SbBody').__sig = null;
          renderSb();
        }).catch(function () { toast('미쁠 조언 실패 — 잠시 후 다시'); });
      }
    });
  }

  /* ============================================================
     ⑬ 지금 우리 가족 기분 (실시간 이모티콘 보드 · 홈 최상단 고정)
     DOC.v9.mood[mid] = {e, note, at, ymd} · DOC.v9.moodHist[id] = {mid,e,note,at,ymd}
     ============================================================ */
  var MOODS = [
    { e: '😊', t: '행복·좋음' }, { e: '🥰', t: '설렘·사랑' }, { e: '😎', t: '뿌듯·신남' }, { e: '😐', t: '보통·무난' },
    { e: '😴', t: '피곤·졸림' }, { e: '😓', t: '힘듦·지침' }, { e: '😢', t: '속상·슬픔' }, { e: '😡', t: '화남·짜증' },
    { e: '🤩', t: '기대·할 일 있음' }, { e: '🥺', t: '아쉽·보고 싶다' }, { e: '🤒', t: '아파요' }, { e: '🕺', t: '득템·대박' }
  ];
  function renderMood() {
    var v = V9(), box = $('v9MoodBody');
    if (!v || !box) return;
    var ms = F.members();
    var html = '<div class="mo9-grid">' + ms.map(function (m) {
      var r = v.mood[m.id] || {};
      var mine = me() && m.id === me().id;
      var when = r.at ? (new Date(r.at).toDateString() === new Date().toDateString() ? '오늘 ' + F.hhmm(r.at) : F.ago(r.at)) : '';
      return '<button type="button" class="mo9-cell' + (mine ? ' mine' : '') + (r.e ? '' : ' empty') + '" data-mo9sel="' + (mine ? '1' : '') + '">' +
        '<span class="e">' + (r.e || '🫥') + '</span>' +
        '<b>' + (m.emoji || '🧑') + ' ' + esc(m.name) + '</b>' +
        (r.note ? '<small class="note">' + esc(r.note) + '</small>' : (mine ? '<small class="note none">눌러서 기분 남기기</small>' : '<small class="note none">기록 전</small>')) +
        (when ? '<small class="at">' + esc(when) + '</small>' : '') +
        '</button>';
    }).join('') + '</div>' +
    '<div class="mo9-foot"><span class="mo9-tip">내 칸을 누르면 오늘 기분을 남길 수 있어요</span></div>';
    if (box.__sig !== html) { box.__sig = html; box.innerHTML = html; }
  }
  function moodSheet() {
    var v = V9();
    var cur = v.mood[mid()] || {};
    F.openSheet('<h3>🎭 지금 내 기분은?</h3>' +
      '<div class="sdesc">이모티콘과 한마디를 남기면 가족 모두가 홈에서 바로 봐요.</div>' +
      '<div class="mo9-grid pick">' + MOODS.map(function (m) {
        return '<button type="button" class="mo9-cell" data-mo9e="' + m.e + '">' +
          '<span class="e">' + m.e + '</span><small>' + m.t + '</small></button>';
      }).join('') + '</div>' +
      '<div class="form-row"><label>한마디 (선택)</label><input class="field" id="mo9Note" maxlength="30" value="' + esc(cur.note || '') + '" placeholder="예: 오늘 시험 화이팅!"></div>' +
      '<button type="button" class="btn" id="mo9Save" style="margin-top:6px">기분 저장하기</button>');
    var sel = { e: cur.e || '', t: cur.t || '' };
    var paint = function () {
      document.querySelectorAll('[data-mo9e]').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-mo9e') === sel.e);
      });
    };
    paint();
    $('sheet').addEventListener('click', function h(ev) {
      var b = ev.target.closest('[data-mo9e]');
      if (b) { sel = { e: b.getAttribute('data-mo9e'), t: b.textContent || '' }; paint(); }
    });
    $('mo9Save').onclick = function () {
      if (!sel.e) { toast('기분 이모티콘을 골라 주세요'); return; }
      var note = ($('mo9Note').value || '').trim();
      var v2 = V9();
      v2.mood[mid()] = { e: sel.e, t: sel.t, note: note, at: now(), ymd: todayYmd() };
      var hid = 'm' + now().toString(36) + Math.random().toString(36).slice(2, 4);
      v2.moodHist[hid] = { mid: mid(), e: sel.e, t: sel.t, note: note, at: now(), ymd: todayYmd() };
      save();
      logEdit('기분 보드 변경', sel.e + ' ' + sel.t + (note ? ' · ' + note : ''));
      F.closeSheet();
      $('v9MoodBody').__sig = null;
      renderMood();
      toast(sel.e + ' 오늘 기분을 가족에게 알렸어요!');
    };
  }
  function wireMood() {
    document.addEventListener('click', function (e) {
      var v = V9();
      if (!v) return;
      var sel = e.target.closest('[data-mo9sel="1"]');
      if (sel) { moodSheet(); return; }
    });
  }

  /* ============================================================
     카드 마크업
     ============================================================ */
  /* V12: 카드가 다른 탭(패널)으로 옮겨져 있으면 홈의 기준 노드로 insertBefore 하면 오류가 난다.
     기준 노드가 홈의 자식일 때만 그 앞에 넣고, 아니면 끝에 붙인다. */
  function insHome(home, el, ref) {
    if (ref && ref.parentNode === home && ref !== el) home.insertBefore(el, ref);
    else home.appendChild(el);
  }
  function ensureHomeCards() {
    var home = $('view-home');
    if (!home) return;
    /* id 없는 원래 카드에도 안정적 자동 id를 부여해 꾸미기(순서·숨김) 대상에 포함 */
    Array.prototype.forEach.call(home.children, function (ch) {
      if (ch.id) return;
      var h = ch.querySelector ? ch.querySelector('h2, b') : null;
      var key = h ? h.textContent.trim() : (ch.className || 'el');
      var hsh = 0;
      for (var i = 0; i < key.length; i++) hsh = (hsh * 31 + key.charCodeAt(i)) >>> 0;
      ch.id = 'v9n' + hsh.toString(36);
    });
    var brief = $('briefCard');
    /* 삽입 앵커를 한 번 고정해 카드 순서가 뒤집히지 않게 한다 */
    var anchor = (brief && brief.parentNode === home) ? brief.nextSibling : null;
    var mk = function (id, cls, html) {
      if ($(id)) return;
      var div = document.createElement('div');
      div.id = id;
      div.className = cls || 'card';
      div.innerHTML = html;
      insHome(home, div, anchor);
    };
    /* 명언: 날씨 카드(overcast) 인근 → briefCard 위에 둔다 */
    /* 기분 보드: 홈 가장 위(꾸미기 버튼 바로 아래) 고정 */
    if (!$('v9MoodCard')) {
      var mo = document.createElement('div');
      mo.id = 'v9MoodCard';
      mo.className = 'card';
      mo.style.cssText = 'border:1.5px solid #F6D9E4;background:linear-gradient(180deg,#FFF5F8,#FFFFFF)';
      mo.innerHTML = '<div class="card-head"><h2>🎭 지금 우리 가족 기분</h2><span class="sub">실시간 · 원터치 공유</span></div><div id="v9MoodBody"></div>';
      /* 가장 위쪽 고정: 달력 배너 위(꾸미기 버튼 바로 아래) */
      var top = $('famCalBanner');
      insHome(home, mo, (top && top.parentNode === home) ? top : home.firstChild);
    }
    if (!$('v9QuoteCard')) {
      var q = document.createElement('div');
      q.id = 'v9QuoteCard';
      q.className = 'card';
      q.style.cssText = 'border:1.5px solid #EDE3C8;background:linear-gradient(180deg,#FFFBF0,#FFFFFF)';
      q.innerHTML = '<div class="card-head"><h2>📖 오늘의 명언 & 가족 한마디</h2><span class="sub" id="v9QuoteDate">–</span></div><div id="v9QuoteBody"></div>';
      insHome(home, q, (brief && brief.parentNode === home) ? brief : home.firstChild);
    }
    mk('v9PodCard', 'card', '<div class="card-head"><h2>⭐ 오늘의 대표사진</h2><span class="sub" id="v9PodDate">–</span></div><div id="v9PodBody"></div>');
    if (!$('v9ShiftCard')) {
      var sh = document.createElement('div');
      sh.id = 'v9ShiftCard';
      sh.className = 'card';
      sh.style.cssText = 'border:1.5px solid #F5D9C8;background:linear-gradient(180deg,#FFF6F0,#FFFFFF)';
      sh.innerHTML = '<div class="card-head"><h2>🗓️ 통합 근무표 · 등교표</h2><button type="button" class="v4-tag" id="v9ShiftEdit" style="border:none">출근·방학 설정</button></div>' +
        '<div class="sh9-strip" id="v9ShiftStrip"></div>' +
        '<div class="hint" id="v9ShiftNote">–</div>';
      insHome(home, sh, (brief && brief.parentNode === home) ? brief.nextSibling : null);
    }
    mk('v9DdayCard', 'card', '<div class="card-head"><h2>🎂 우리 가족 디데이</h2><span class="sub" id="v9DdaySub">–</span></div><div id="v9DdayBody"></div>');
    /* 띠 운세는 생일·디데이 바로 아래 — 생일을 등록하면 그 자리에서 띠가 정해진다 */
    if (!$('v9FortuneCard')) {
      var fz = document.createElement('div');
      fz.id = 'v9FortuneCard';
      fz.className = 'card';
      fz.style.cssText = 'border:1.5px solid #E3DCF7;background:linear-gradient(180deg,#F8F4FF,#FFFFFF)';
      fz.innerHTML = '<div class="card-head"><h2>🐲✨ 우리 가족 띠·별자리 &amp; 맞춤 자료</h2><span class="sub" id="v9FortuneDate">–</span></div><div id="v9FortuneBody"></div>';
      var ddC = $('v9DdayCard');
      insHome(home, fz, (ddC && ddC.parentNode === home) ? ddC.nextSibling : null);
    }
    if (!$('v9MagCard')) {
      var mg = document.createElement('div');
      mg.id = 'v9MagCard';
      mg.className = 'card';
      mg.style.cssText = 'border:1.5px solid #D8EBFF;background:linear-gradient(180deg,#F3F9FF,#FFFFFF)';
      mg.innerHTML = '<div class="card-head"><h2>📰✨ 우리 가족 재미있는 정보 매거진</h2><span class="sub" id="v9MagSub">–</span></div><div id="v9MagBody"></div>';
      var fzC = $('v9FortuneCard');
      insHome(home, mg, (fzC && fzC.parentNode === home) ? fzC.nextSibling : null);
    }
    mk('v9GoalsCard', 'card', '<div class="card-head"><h2>🎯 우리 가족 목표 배너</h2><span class="sub">이번 주 · 이번 달 · 장래희망</span></div><div id="v9GoalsBody"></div>');
    mk('v9SleepCard', 'card', '<div class="card-head"><h2>😴 수면·피로도·에너지</h2><span class="sub">원터치 기록 · 자동 추정</span></div><div id="v9SleepBody"></div>');
    mk('v9SchoolCard', 'card', '<div class="card-head"><h2>🎒 등교·귀가 안심 기록</h2><span class="sub" id="v9SchoolSum">–</span></div><div id="v9SchoolBody"></div>');
    mk('v9NewsCard', 'card', '<div class="card-head"><h2>📰 학교·교육 소식</h2><span class="sub" id="v9NewsSub">–</span></div><div id="v9NewsBody"></div>');
    mk('v9LocalCard', 'card', '<div class="card-head"><h2>🏞️ 파주 주변 나들이·행사</h2><span class="sub" id="v9LocalSub">–</span></div><div id="v9LocalBody"></div>');
    mk('v9WkCard', 'card', '<div class="card-head"><h2>🎡 이번 주말 뭐할까 · 뭐먹을까</h2><span class="sub">네이버·카카오맵 바로 연결</span></div><div id="v9WkBody"></div>');
    mk('v9LogCard', 'card', '<div class="card-head"><h2>🕘 홈 꾸미기 기록</h2><span class="sub">누가 · 언제 · 무엇을</span></div><div id="v9LogBody"></div>');
    decorateEdit();
  }
  function stampDates() {
    var x = new Date();
    var lbl = (x.getMonth() + 1) + '월 ' + x.getDate() + '일';
    ['v9QuoteDate', 'v9PodDate'].forEach(function (id) {
      var el = $(id);
      if (el && el.textContent !== lbl) el.textContent = lbl;
    });
  }

  function render() {
    if (!ON || !F || !F.doc() || !F.me()) return;
    ensureHomeCards();
    applyLayout();
    placeFortune();
    stampDates();
    renderMood();
    renderQuote();
    renderPod();
    renderShift();
    renderDday();
    renderFortunes();
    renderGoals();
    renderSleep();
    renderSchool();
    renderFeed();
    renderWeekend();
    renderSb();
    renderLog();
    robotBtn();
    try {
      var sbx = V9() && sbOf();
      var tots = sbx ? sbTotals(sbx) : {};
      var sumEl = $('v9SbSum');
      if (sumEl && sbx) sumEl.textContent = F.members().map(function (m) { return m.name + ' ' + ((tots[m.id] || 0) > 0 ? '+' : '') + (tots[m.id] || 0); }).join(' · ');
    } catch (e) {}
  }
  function mount(FAM) {
    if (ON) return;
    F = FAM; ON = true;
    wireQuote(); wirePod(); wireShift(); wireDday(); wireFeed(); wireFortunes(); wireGoals(); wireSleep(); wireSchool(); wireSb(); wireMood();
    render();
  }
  setInterval(function () {
    if (!ON && global.FAM && global.FAM.doc && global.FAM.doc() && global.FAM.me && global.FAM.me()) mount(global.FAM);
  }, 1500);

  var prevRender = global.__FAM_RENDER;
  global.__FAM_RENDER = function () {
    if (prevRender) { try { prevRender(); } catch (e) {} }
    try { render(); } catch (e) { console.warn('HOME9 render', e); }
  };
  var prevView = global.__FAM_VIEW;
  global.__FAM_VIEW = function (v) {
    if (prevView) { try { prevView(v); } catch (e) {} }
    if (v === 'home') { try { render(); } catch (e) {} }
  };

  /* 스타일 */
  function style() {
    if ($('h9style')) return;
    var s = document.createElement('style');
    s.id = 'h9style';
    s.textContent = [
      '.v9-card-hidden{display:none !important}',
      '.v9-editbar{display:flex;justify-content:flex-end;margin-bottom:8px}',
      '.v9-editbar .btn{padding:8px 14px;font-size:12.5px;font-weight:800;border-radius:12px;background:#F1F4F5;color:#3C4450}',
      '.q9{display:flex;flex-direction:column;gap:9px}',
      '.q9-row{display:flex;gap:8px;align-items:flex-start}',
      '.q9-ico{font-size:18px;line-height:1.3}',
      '.q9-body b{font-size:13.5px;letter-spacing:-.2px;display:block;line-height:1.45}',
      '.q9-body small{color:#79838F;font-size:11px;display:block;margin-top:2px}',
      '.q9-acts{display:flex;gap:6px;flex-wrap:wrap}',
      '.pod9 .pod9-ph{border-radius:16px;overflow:hidden;aspect-ratio:16/9;background:#F1F4F5;display:flex;align-items:center;justify-content:center;font-size:34px}',
      '.pod9 .pod9-ph img{width:100%;height:100%;object-fit:cover;display:block}',
      '.pod9-cap{display:flex;flex-direction:column;margin-top:7px}',
      '.pod9-cap b{font-size:13px;font-weight:800}',
      '.pod9-cap small{color:#79838F;font-size:11px}',
      '.pod9.empty .pod9-ph{color:#B8C1CA}',
      '.pod9-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;max-height:50vh;overflow:auto}',
      '.pod9-cell{aspect-ratio:1/1;border-radius:12px;overflow:hidden;border:2px solid transparent;padding:0;background:#F1F4F5}',
      '.pod9-cell.on,.pod9-cell:active{border-color:#0E9F6E}',
      '.pod9-cell img{width:100%;height:100%;object-fit:cover;display:block}',
      '.sh9-strip{display:flex;gap:4px;overflow-x:auto;padding:4px 2px 6px}',
      '.sh9-cell{flex:0 0 58px;display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 2px;border-radius:12px;background:#FAFBFB;border:1.5px solid #EDF1F4;font-size:10.5px;font-weight:800}',
      '.sh9-cell.today{border-color:#12B886;background:#F0FBF6}',
      '.sh9-cell .d{color:#3C4450}',
      '.sh9-cell .w{color:#9AA4AF;font-size:9.5px}',
      '.sh9-cell .sg{padding:2px 8px;border-radius:20px;font-size:10px}',
      '.sh9-cell .sg.work{background:#FFECEC;color:#D9534F}',
      '.sh9-cell .sg.rest{background:#E7F8F1;color:#0A7D56}',
      '.sh9-cell .sg.vac{background:#F3EBFF;color:#7C4DD9}',
      '.sh9-cell .su{background:#FFF1E5;color:#C96A1E;padding:1.5px 7px;border-radius:20px;font-size:9.5px}',
      '.sh9-cell .sc{background:#EAF2FF;color:#2F6FD0;padding:1.5px 7px;border-radius:20px;font-size:9.5px}',
      '.sh9-cell .sc.off{background:#F1F4F5;color:#79838F}',
      '.dow-grid{display:flex;gap:5px}',
      '.dow{flex:1;padding:9px 0;border-radius:11px;background:#F1F4F5;font-weight:800;font-size:12.5px;color:#5C6673;border:1.5px solid transparent}',
      '.dow.on{background:#FFEDE0;color:#C96A1E;border-color:#F5C9A8}',
      '.dd9{display:flex;align-items:center;gap:9px;padding:9px 4px;border-bottom:1px dashed #EDF1F4;font-size:12.5px}',
      '.dd9 b{font-weight:800;min-width:56px}',
      '.dd9 span{font-weight:900;color:#0A7D56}',
      '.dd9 .bb{color:#C96A1E;font-weight:700;margin-left:auto;font-size:11.5px}',
      '.dd9-del{color:#B8C1CA;font-size:13px;padding:2px 5px}',
      '.dd9x{display:flex;align-items:center;gap:8px;padding:9px 2px;border-bottom:1px dashed #EDF1F4}',
      '.dd9x.today{background:#FFFBF0;border-radius:12px;padding:9px 8px}',
      '.dd9x-b{display:flex;align-items:center;gap:8px;flex:1;min-width:0}',
      '.dd9x-e{font-size:17px;flex:none;line-height:1}',
      '.dd9x-t{min-width:0}',
      '.dd9x-t b{display:block;font-size:13px;font-weight:800;letter-spacing:-.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.dd9x-t small{display:block;font-size:10.5px;color:#8792A0;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.dd9x-d{flex:none;font-size:12px;font-weight:900;color:#0A7D56;background:#E7F8F1;border-radius:20px;padding:4px 9px;letter-spacing:-.2px}',
      '.dd9x.today .dd9x-d{background:#0A7D56;color:#fff}',
      '.fo9-row{display:flex;gap:9px;padding:9px 2px;border-bottom:1px dashed #EDF1F4;align-items:flex-start}',
      '.fo9-row:last-of-type{border-bottom:none}',
      '.fo9-badge{flex:none;width:36px;height:36px;border-radius:12px;background:#F3EEFF;display:flex;align-items:center;justify-content:center;font-size:20px;line-height:1}',
      '.fo9-t{flex:1;min-width:0}',
      '.fo9-t b{font-size:12.5px;font-weight:800;display:block;letter-spacing:-.2px;line-height:1.35}',
      '.fo9-t b i{font-style:normal;font-size:10.5px;font-weight:800;color:#7C4DD9;background:#F3EEFF;border-radius:20px;padding:1.5px 7px;margin-left:4px;vertical-align:1px}',
      '.fo9-t small{display:block;font-size:11.5px;color:#5C6673;line-height:1.5;margin-top:3px;word-break:keep-all}',
      '.fo9-chips{display:flex;gap:5px;flex-wrap:wrap;margin-top:5px}',
      '.fo9-chip{display:inline-flex;align-items:center;gap:4px;font-size:10.5px;font-weight:800;color:#3C4450;background:#F7F5FB;border-radius:20px;padding:2.5px 8px;letter-spacing:-.2px}',
      '.fo9-dot{width:9px;height:9px;border-radius:50%;display:inline-block;border:1px solid rgba(0,0,0,.08)}',
      '.fo9-foot{display:flex;justify-content:flex-end;margin-top:8px}',
      '.fo9-foot .btn{width:auto;min-height:0;height:auto;padding:9px 14px;font-size:12.5px;border-radius:11px}',
      '.fo9-all{margin-top:8px;border-top:1px dashed #EDF1F4;padding-top:5px}',
      '.fo9-line{display:flex;align-items:center;gap:7px;padding:5px 3px;font-size:11.5px;border-bottom:1px dashed #F4F6F8}',
      '.fo9-line:last-child{border-bottom:none}',
      '.fo9-line .zz{flex:none;width:18px;text-align:center;font-size:15px;line-height:1}',
      '.fo9-line b{flex:none;width:48px;font-size:11.5px;font-weight:800;letter-spacing:-.3px}',
      '.fo9-line small{flex:1;min-width:0;color:#79838F;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.fo9-line .st{flex:none;color:#E2A93B;font-size:10px;letter-spacing:-1px}',
      '.fo9-line.mine{background:#FBF9FF;border-radius:10px}',
      '.fo9-line.mine b{color:#7C4DD9}',
      '.dd9x-x{flex:none;border:0;background:none;color:#C3CAD2;font-size:13px;padding:4px 2px}',
      '.fd9{display:block;padding:10px 2px;border-bottom:1px dashed #EDF1F4;text-decoration:none;color:inherit}',
      '.fd9:active{opacity:.6}',
      '.fd9-tag{display:inline-block;font-size:10px;font-weight:800;color:#0A7D56;background:#E7F8F1;border-radius:20px;padding:2px 8px;margin-bottom:4px}',
      '.fd9 b{display:block;font-size:13px;font-weight:800;line-height:1.4;letter-spacing:-.2px}',
      '.fd9-meta{display:block;font-size:11px;font-weight:700;color:#0A7D56;margin-top:3px}',
      '.fd9 small{display:block;font-size:11.5px;color:#5C6673;line-height:1.5;margin-top:3px}',
      '.fd9 em{display:block;font-size:10.5px;color:#9AA4AF;font-style:normal;margin-top:4px}',
      '.fd9-skel{padding:16px 4px;font-size:12px;color:#8792A0;text-align:center}',
      '.fd9-chips{display:flex;gap:6px;overflow-x:auto;padding:9px 0 2px;-webkit-overflow-scrolling:touch}',
      '.fd9-chip{flex:none;font-size:11px;font-weight:700;color:#3C4450;background:#F1F4F5;border:0;border-radius:20px;padding:7px 10px;text-decoration:none}',
      '.fd9-re{color:#0A7D56;background:#EAF7F1}',
      '.fd9-spots{margin-top:10px;padding-top:9px;border-top:1px dashed #EDF1F4;display:flex;flex-direction:column;gap:6px}',
      '.fd9-spots>b{font-size:11.5px;font-weight:800;color:#3C4450}',
      '.fd9-spots a{display:flex;align-items:baseline;gap:7px;text-decoration:none;color:inherit;font-size:12px;font-weight:800}',
      '.fd9-spots a small{font-size:10.5px;font-weight:600;color:#8792A0}',
      '.nw9{border:1.5px solid #EDF1F4;border-radius:14px;padding:9px 10px;margin-bottom:8px;background:#FBFDFC}',
      '.nw9-h{font-size:12px;font-weight:900;color:#3C4450;margin-bottom:5px}',
      '.nw9-item{display:flex;align-items:center;gap:7px;padding:5px 2px;font-size:12px;color:#14181D;text-decoration:none;border-top:1px dashed #EDF1F4}',
      '.nw9-item:first-of-type{border-top:none}',
      '.nw9-item .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}',
      '.nw9-item .w{font-size:10px;color:#9AA4AF;flex:none}',
      '.wk9{display:flex;gap:9px}',
      '.wk9-col{flex:1;background:#FBFDFC;border:1.5px solid #EDF1F4;border-radius:14px;padding:9px 10px}',
      '.wk9-h{font-size:11.5px;font-weight:900;color:#3C4450;margin-bottom:5px}',
      '.wk9-item{padding:5px 0;border-top:1px dashed #EDF1F4;font-size:12px}',
      '.wk9-item b{display:block;font-weight:800;letter-spacing:-.2px;line-height:1.4}',
      '.wk9-item .lk{display:flex;gap:5px;margin-top:3px}',
      '.wk9-item .lk a{font-size:10px;font-weight:800;text-decoration:none;padding:2.5px 8px;border-radius:20px;background:#FFF7DB;color:#8A6A00}',
      '.wk9-item .lk a:last-child{background:#F0F5FF;color:#2F6FD0}',
      '.wk9-near{display:flex;align-items:center;flex-wrap:wrap;gap:5px;margin-top:9px;font-size:11px;font-weight:800;color:#5C6673}',
      '.wk9-near a{font-size:10.5px;font-weight:800;text-decoration:none;padding:3px 8px;border-radius:20px;background:#F1F4F5;color:#3C4450}',
      '.gl9{border:1.5px solid #EDF1F4;border-radius:14px;padding:10px;margin-bottom:8px;background:#FBFDFC}',
      '.gl9-head{font-size:13px;font-weight:800;margin-bottom:5px}',
      '.gl9-mine{font-size:10px;background:#E7F8F1;color:#0A7D56;border-radius:20px;padding:2px 8px;font-weight:800}',
      '.gl9-row{display:flex;gap:7px;font-size:12px;padding:3px 0;align-items:baseline}',
      '.gl9-row span{color:#79838F;flex:0 0 72px;font-weight:700;font-size:11px}',
      '.gl9-row b{font-weight:800;letter-spacing:-.2px}',
      '.gl9-empty{color:#B8C1CA;font-weight:400;font-style:normal}',
      '.gl9-acts{display:flex;gap:6px;margin-top:6px}',
      '.sl9{border:1.5px solid #EDF1F4;border-radius:14px;padding:9px 11px;margin-bottom:8px;background:#FBFDFC}',
      '.sl9.me{border-color:#BFEBD8;background:#F6FCF9}',
      '.sl9-n{font-size:12.5px;font-weight:800;display:flex;align-items:center;gap:6px}',
      '.sl9-zzz{font-size:10px;background:#F3EBFF;color:#7C4DD9;border-radius:20px;padding:2px 8px}',
      '.sl9-stats{display:flex;gap:9px;font-size:11.5px;font-weight:800;color:#3C4450;margin:5px 0 4px}',
      '.sl9-bar{height:7px;border-radius:20px;background:#EDF1F4;overflow:hidden}',
      '.sl9-bar i{display:block;height:100%;border-radius:20px;background:linear-gradient(90deg,#0E9F6E,#54C99B)}',
      '.sl9-none{color:#9AA4AF;font-size:11px}',
      '.sl9-btns{display:flex;gap:6px;margin-top:7px}',
      '.sc9{border:1.5px solid #EDF1F4;border-radius:14px;padding:9px 11px;margin-bottom:8px;background:#FBFDFC}',
      '.sc9-head{font-size:12.5px;font-weight:800;margin-bottom:5px}',
      '.sc9-flow{display:flex;gap:5px;flex-wrap:wrap}',
      '.sc9-step{font-size:10.5px;font-weight:800;padding:3px 8px;border-radius:20px;background:#F1F4F5;color:#79838F}',
      '.sc9-step.on{background:#E7F8F1;color:#0A7D56}',
      '.sc9-btns{display:flex;gap:5px;margin-top:7px}',
      '.sb9-scores{display:grid;grid-template-columns:repeat(2,1fr);gap:7px;margin-bottom:9px}',
      '.sb9-me{border:1.5px solid #EDF1F4;border-radius:12px;padding:8px 10px;background:#FBFDFC;display:flex;flex-wrap:wrap;align-items:center;gap:5px}',
      '.sb9-me.me{border-color:#BFEBD8;background:#F6FCF9}',
      '.sb9-me b{font-size:12.5px;font-weight:800;width:100%;display:flex;gap:5px}',
      '.sb9-me .pt{font-weight:900;color:#0A7D56;font-size:13px}',
      '.sb9-me .pt.neg{color:#D9534F}',
      '.sb9-me .ratio{font-size:10px;color:#9AA4AF;margin-left:auto}',
      '.sb9-bar{width:100%;height:6px;border-radius:20px;background:#EDF1F4;overflow:hidden}',
      '.sb9-bar i{display:block;height:100%;background:linear-gradient(90deg,#0E9F6E,#54C99B)}',
      '.sb9-acts{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:9px}',
      '.sb9-h{font-size:11.5px;font-weight:900;color:#5C6673;margin:8px 0 5px}',
      '.sb9-pend{background:#FFF9F2;border:1.5px solid #F5D9C8;border-radius:14px;padding:9px 10px;margin-bottom:9px}',
      '.sb9-pend-row{display:flex;align-items:center;gap:8px;padding:5px 0;font-size:12px}',
      '.sb9-pend-row img{width:46px;height:46px;border-radius:10px;object-fit:cover;flex:none}',
      '.sb9-pend-row .tx{flex:1;min-width:0}',
      '.sb9-pend-row .tx b{font-weight:800;display:block}',
      '.sb9-pend-row .tx small{color:#79838F;font-size:11px}',
      '.sb9-pend-row .ops{display:flex;gap:4px;flex:none}',
      '.sb9-pend-row .ops .ok{background:#0E9F6E;color:#fff;font-weight:800;font-size:11px;padding:5px 9px;border-radius:9px}',
      '.sb9-pend-row .ops .no{background:#F1F4F5;color:#5C6673;font-weight:800;font-size:11px;padding:5px 9px;border-radius:9px}',
      '.sb9-pend-row .wait{font-size:10px;background:#F1F4F5;color:#79838F;border-radius:20px;padding:3px 8px;font-weight:800}',
      '.sb9-row{display:flex;align-items:baseline;gap:7px;font-size:12px;padding:5px 2px;border-bottom:1px dashed #EDF1F4}',
      '.sb9-row .tx{flex:1;min-width:0}',
      '.sb9-row .tx b{font-weight:800}',
      '.sb9-row .tx small{display:block;color:#79838F;font-size:11px}',
      '.sb9-row .who{color:#9AA4AF;font-size:10.5px;flex:none}',
      '.sb9-row .pt{font-weight:900;color:#0A7D56;flex:none}',
      '.sb9-adv{background:linear-gradient(180deg,#F7FBFF,#FFFFFF);border:1.5px solid #DCE7FA;border-radius:14px;padding:10px 11px;margin-top:9px}',
      '.sb9-adv #sb9AdvTxt{font-size:12px;line-height:1.6;color:#2F3B47;word-break:keep-all}',
      '.sb9-catrow{display:flex;gap:6px;margin-bottom:6px;align-items:center}',
      '.mo9-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}',
      '.mo9-grid.pick{max-height:44vh;overflow:auto;padding:2px}',
      '.mo9-cell{display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 3px;border-radius:13px;background:#FBFDFC;border:1.5px solid #EDF1F4;min-width:0}',
      '.mo9-cell .e{font-size:24px;line-height:1.15}',
      '.mo9-cell b{font-size:11px;font-weight:800;letter-spacing:-.2px;color:#3C4450;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.mo9-cell .note{font-size:9.5px;color:#79838F;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.mo9-cell .note.none{color:#C3CBD3}',
      '.mo9-cell .at{font-size:9px;color:#B8C1CA}',
      '.mo9-cell.mine{border-color:#F0B9CE;background:#FFF7FA}',
      '.mo9-cell.empty .e{opacity:.45}',
      '.mo9-cell:active{transform:scale(.97)}',
      '.mo9-cell.on{border-color:#E56A9A;background:#FFEFF5}',
      '.mo9-cell.pick .e{font-size:26px}',
      '.mo9-cell.pick small{font-size:9.5px;font-weight:800;color:#5C6673}',
      '.mo9-foot{display:flex;justify-content:flex-end;margin-top:7px}',
      '.mo9-foot .btn{border-radius:11px;background:#F7F4F8;color:#7C4D70}',
      '.ly9-row{display:flex;align-items:center;gap:7px;padding:8px 2px;border-bottom:1px dashed #EDF1F4;font-size:12.5px}',
      '.ly9-row.off .n{color:#B8C1CA;text-decoration:line-through}',
      '.ly9-row .n{flex:1;font-weight:800}',
      '.ly9-row .ops{display:flex;gap:4px}',
      '.ly9-row .ops button{padding:5px 9px;border-radius:9px;background:#F1F4F5;font-size:11px;font-weight:800;color:#3C4450}',
      '.lg9-row{display:flex;align-items:baseline;gap:6px;font-size:12px;padding:5px 2px;border-bottom:1px dashed #EDF1F4;flex-wrap:wrap}',
      '.lg9-row b{font-weight:800}',
      '.lg9-row .at{margin-left:auto;color:#9AA4AF;font-size:10.5px;flex:none}',
      '#f9robot{position:fixed;right:14px;bottom:calc(148px + var(--safe-b,0px));z-index:60;width:56px;height:56px;border-radius:50%;background:linear-gradient(180deg,#F2FDF8,#E4F9EF);border:1.5px solid #A7F3D0;box-shadow:0 10px 24px rgba(6,148,88,.20);display:flex;align-items:center;justify-content:center;animation:f9bob 3.2s ease-in-out infinite}',
'#f9robot svg,#f9robot img{display:block;pointer-events:none}',
'#f9robot img{width:100%;height:100%;object-fit:contain;border-radius:50%}',
'#f9robot:active{transform:scale(.93)}',
'@keyframes f9bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}',
'#f9chat{position:fixed;right:12px;bottom:calc(96px + var(--safe-b,0px));z-index:75;width:min(340px,calc(100vw - 24px));background:#fff;border-radius:20px;border:1.5px solid #D7EDE2;box-shadow:0 16px 40px rgba(20,24,29,.18);overflow:hidden;display:flex;flex-direction:column;max-height:70vh}',
'#f9chat.hidden{display:none}',
'.f9chat-head{display:flex;align-items:center;gap:7px;padding:10px 12px;background:linear-gradient(135deg,#0E9F6E,#12B886);color:#fff}',
'.f9chat-av{flex:none;width:26px;height:26px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden}',
'.f9chat-av img{width:100%;height:100%;object-fit:contain;display:block}',
'.f9chat-title{display:flex;flex-direction:column;line-height:1.15;font-weight:900;font-size:13.5px}',
'.f9chat-title small{font-weight:700;font-size:9.5px;opacity:.9}',
'.f9chat-head .f9h{width:27px;height:27px;border-radius:9px;background:rgba(255,255,255,.22);color:#fff;font-size:12px;line-height:1;display:flex;align-items:center;justify-content:center;flex:none}',
'.f9chat-head .f9h:active{background:rgba(255,255,255,.4)}',
'#f9chatKey{margin-left:auto}',
'.f9chat-body{flex:1;overflow:auto;padding:11px;display:flex;flex-direction:column;gap:7px;min-height:160px}',
'.f9-row{display:flex;align-items:flex-end;gap:6px;width:100%}',
'.f9-row.me{justify-content:flex-end}',
'.f9-av{flex:none;border-radius:50%;background:#fff;border:1px solid #DCE9E3;display:flex;align-items:center;justify-content:center;margin-bottom:2px;overflow:hidden}',
'.f9-av img{width:100%;height:100%;object-fit:contain;display:block}',
'.f9-msg{max-width:82%;padding:8px 11px;border-radius:14px;font-size:12.5px;line-height:1.5;white-space:pre-wrap;word-break:keep-all}',
'.f9-msg.me{background:#0E9F6E;color:#fff;border-bottom-right-radius:5px}',
'.f9-msg.ai{background:#F1F4F5;color:#14181D;border-bottom-left-radius:5px}',
'.f9-msg.err{background:#FFF4F2;border:1px solid #FFD9D2;color:#7A271A}',
'.f9-err-btn{margin-top:7px;padding:6px 10px;border-radius:9px;background:#0E9F6E;color:#fff;font-size:11.5px;font-weight:800}',
'.f9chat-foot{display:flex;gap:6px;padding:9px;border-top:1px solid #EDF1F4}',
'.f9chat-foot input{flex:1;padding:10px 12px;border:1.5px solid #E3E9ED;border-radius:12px;outline:none}',
'.f9chat-foot button{padding:0 14px;border-radius:12px;background:#0E9F6E;color:#fff;font-weight:800}'
    ].join('');
    document.head.appendChild(s);
  }
  style();

  /* 다른 모듈(용돈·위시·주말 추천 등)도 같은 실시간 문맥을 쓸 수 있게 열어 둔다 */
  global.FAM9LIVE = {
    build: function () { try { return buildLiveFamContext(); } catch (e) { return ''; } },
    brief: function (n) {
      var t = '';
      try { t = buildLiveFamContext(); } catch (e) { t = ''; }
      if (!t) return '';
      var keep = String(n || 1200);
      return t.length > Number(keep) ? t.slice(0, Number(keep)) + '…' : t;
    }
  };
})(window);
