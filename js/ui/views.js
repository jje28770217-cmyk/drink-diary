/* ui/views.js - 화면 마크업(HTML 문자열)만 만든다. 데이터 계산·저장은 core/ 를 호출하고, 이벤트는 ui/app.js 가 처리.
   디자인을 바꿀 때는 이 파일(구조)과 css/ (스타일), images/ (이미지)만 수정하면 되고 core/ 는 건드릴 필요가 없습니다.
   버튼은 data-act / data-v 속성으로 동작을 알리므로, 마크업을 바꿔도 data-act 값과 id 만 유지하면 기능이 그대로 동작합니다.
   시안(stitch/): 초록 톤 카드형. 시안의 근거 없는 건강 수치·조언 문구와 동작하지 않는 요소(프로필·이미지 저장·로고)는 넣지 않았습니다. */
(function (root) {
  'use strict';
  const DB = root.DB;

  /* 디자인 상수: 이미지 크기(px) */
  const SIZE = { card: 84, cal: 56, hero: 62, heroMany: 44, tile: 46, row: 46, stat: 44, pt: 36, prow: 38 };
  const CAT_EMOJI = { soju: '🍶', beer: '🍺', makgeolli: '🥣', wine: '🍷', whisky: '🥃', highball: '🍹', etc: '🍸' };
  const svg = (p, extra) => `<svg viewBox="0 0 24 24" ${extra || ''} aria-hidden="true">${p}</svg>`;
  const I = {
    cal: svg('<rect x="3.5" y="5" width="17" height="15" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    stats: svg('<path d="M5 20V11M12 20V5M19 20v-7"/>'),
    rec: svg('<path d="M12 5v14M5 12h14"/>'),
    report: svg('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>'),
    set: svg('<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.400-2.300.9a7 7 0 0 0-2-1.200L14.300 3h-4l-.4 2.600a7 7 0 0 0-2 1.200l-2.300-.9-2 3.400 2 1.500A7 7 0 0 0 5 12c0 .4 0 .8.1 1.200l-2 1.500 2 3.400 2.300-.9c.6.500 1.300.9 2 1.200l.4 2.600h4l.4-2.600c.7-.3 1.400-.7 2-1.200l2.300.9 2-3.400-2-1.500c.1-.4.1-.8.1-1.200z"/>'),
    back: svg('<path d="M15 5l-7 7 7 7"/>'), prev: svg('<path d="M15 5l-7 7 7 7"/>'), next: svg('<path d="M9 5l7 7-7 7"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'), search: svg('<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>'),
    check: svg('<circle cx="12" cy="12" r="8.500"/><path d="M8 12.500l3 3 5-6"/>'),
    glass: svg('<path d="M5 5h14l-7 8zM12 13v7M8 20h8"/>'), leaf: svg('<path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14"/><path d="M5 19l7-7"/>'),
    drop: svg('<path d="M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>'), bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20a2 2 0 0 0 4 0"/>'),
    edit: svg('<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>'), trash: svg('<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>'),
    day: svg('<rect x="3.500" y="5" width="17" height="15" rx="3.500"/><path d="M3.500 10h17"/>'), info: svg('<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5M12 8v.1"/>')
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // 차트 색은 css/tokens.css 의 변수에서 읽음 (디자인 변경 시 CSS 만 수정)
  const tok = (n, f) => { try { return getComputedStyle(root.document.documentElement).getPropertyValue(n).trim() || f; } catch (e) { return f; } };

  function createViews(ctx) {
    const { store, calc, stats, S, GUIDE, DATA } = ctx;
    const { CATS, CAT_NAME } = DATA;
    const img = (id, fill, o) => DB.imageView.render(id, fill, o);
    const { niceDate, r1, r2, fmtQty, qtyLabel, TYPE_LABEL } = calc;
    const catOf = p => p.cat === 'custom' ? 'etc' : p.cat;
    const srcList = list => list.map(x => `${esc(x.org)}, ${esc(x.title)} (${esc(x.year)}) ${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">원문</a>` : ''}`).join('<br>');
    const topbar = () => `<header class="topbar"><span class="brand">드링크 밸런스</span><div class="tb-right">${ctx.cloud && ctx.cloud.configured && ctx.cloud.loggedIn ? '<button class="pill ghost sm" data-act="friendsTab">👥 친구</button>' : ''}<button class="size-btn pdf-btn" data-act="printPdf" aria-label="지금 화면을 PDF로 저장" title="지금 화면을 PDF로 저장">PDF</button><button class="size-btn" data-act="scalePick" aria-label="화면 크기 조절" title="화면 크기 조절">가</button></div></header>`;
    const monthRange = ym => { const [y, m] = ym.split('-').map(Number); return { from: `${y}-${calc.pad(m)}-01`, to: calc.fmt(new Date(y, m, 0)) }; };
    const STATUS_LABEL = { ok: '기준 이내', warn: '경고', sober: '금주', none: '기록 없음' };

    /* ---------- 하단 메뉴 ---------- */
    function nav() {
      const t = (k, label) => `<button data-act="tab" data-v="${k}" class="${S.tab === k ? 'on' : ''}">${I[k]}<span>${label}</span></button>`;
      return `<div class="nav-in">${t('cal', '캘린더')}${t('stats', '통계')}
        <button data-act="tab" data-v="rec" class="plus ${S.tab === 'rec' ? 'on' : ''}"><span class="dot">${I.rec}</span><span>기록하기</span></button>
        ${t('report', '리포트')}${t('set', '설정')}</div>`;
    }

    /* ---------- 사진 ---------- */
    function photoBlock(s) {
      const ids = store.photosOf(s);
      return `<div class="photos"><div class="muted-h">사진${ids.length ? ` <small>${ids.length}장</small>` : ''}</div><div class="pthumbs">${ids.map(id => `<button class="pthumb" data-act="photoView" data-v="${s}|${id}" aria-label="사진 크게 보기"><img data-photo="${id}" alt="${niceDate(s)} 사진"></button>`).join('')}<label class="pthumb add">📷<span>사진 추가</span><input type="file" data-photo-in="${s}" accept="image/*" multiple hidden></label></div></div>`;
    }
    const photoView = (s, id) => `<h2>${niceDate(s)}</h2><img class="photo-big" data-photo="${id}" alt="${niceDate(s)} 사진"><div class="row gap8 mt12"><button class="btn danger sm" data-act="delPhoto" data-v="${s}|${id}">삭제</button><button class="btn ghost sm" data-act="closeSheet">닫기</button></div>`;

    /* ---------- 캘린더 ---------- */
    function dayCard(s) {
      const es = store.entriesOf(s), d = store.dayOf(s) || {}, st = store.dayStatus(s), g = store.gOf(s), th = GUIDE.thresholds(store.profile), a = es.length ? store.analyze(s) : null;
      const bad = st === 'warn', pct = Math.min(100, g / th.dayG * 100);
      let body = '';
      if (es.length) {
        body = `<div class="gauge ${bad ? 'bad' : ''}"><div class="gauge-top"><span>${bad ? esc(a.reasons[0].text) : '하루 참고 기준 이내예요'}</span><b>${r1(g)}g / ${th.dayG}g</b></div>
            <div class="bar"><i style="width:${pct}%"></i></div>
            <small>기준 이내여도 건강 위험이 없다는 뜻은 아니에요. ${esc(GUIDE.SAFE_NOTE)}</small></div>
          <div class="muted-h">마신 음료 내역</div>
          ${es.map(e => `<div class="day-ent"><span class="ptile sm">${img(e.icon, 1, { h: SIZE.cal, shadowRx: 12 })}</span>
            <div class="t"><b>${esc(e.name)}</b><span>${esc(CAT_NAME[e.cat] || '')} · ${e.abv}% · ${esc(qtyLabel(e))} (${Math.round(e.ml)}mL)</span></div>
            <div class="g"><b>${r1(e.g)}g</b><small>순수 알코올</small></div>
            <div class="mini"><button class="mini-btn" data-act="editEntry" data-v="${s}|${e.id}" aria-label="수정">${I.edit}</button><button class="mini-btn danger" data-act="delEntry" data-v="${s}|${e.id}" aria-label="삭제">${I.trash}</button></div></div>`).join('')}`;
      } else body = `<div class="empty tight">${st === 'sober' ? (d.sober ? '금주일로 기록했어요.' : '기록이 없는 날이라 자동으로 금주일로 처리돼요. 마셨다면 "기록 추가"로 남겨 주세요.') : s === calc.todayS() ? '오늘은 아직 기록이 없어요. 안 마시고 하루가 지나면 자동으로 금주일이 돼요.' : s > calc.todayS() ? '아직 오지 않은 날이에요.' : '첫 기록 전의 날이라 집계하지 않아요.'}</div>`;
      return `<section class="card day-card"><div class="day-head"><span class="round">${I.day}</span><div class="sp"><h3>${niceDate(s)}</h3>${d.memo ? `<small>${esc(d.memo)}</small>` : ''}</div><span class="pill st-${st}">${STATUS_LABEL[st]}</span></div>
        ${calc.isBirthday(s, store.profile.birthMonth, store.profile.birthDay) ? '<div class="bd-card"><span class="bd-l"><svg class="hs sm" viewBox="0 0 28 24" aria-hidden="true"><path d="M14 22C14 22 2 14.5 2 7.8 2 4.6 4.5 2 7.6 2c2.4 0 4.7 1.400 6.400 3.700C15.700 3.400 18 2 20.400 2 23.500 2 26 4.600 26 7.800 26 14.500 14 22 14 22z" fill="var(--heart-fill)" stroke="var(--heart-line)" stroke-width="1"/></svg><b>생일이에요</b></span><span class="bd-r"><span class="bd-chk" aria-label="생일 체크">✓</span><small>생일 축하해요! 🎉</small></span></div>' : ''}
        ${body}
        ${photoBlock(s)}
        <div class="btn-row"><button class="btn soft" data-act="addTo" data-v="${s}">${I.plus}기록 추가</button>
          ${!es.length && s === calc.todayS() ? `<button class="btn tint" data-act="sober" data-v="${s}">${I.leaf}${d.sober ? '금주 기록 취소' : '오늘 금주로 바로 기록'}</button>` : ''}
          ${bad ? `<button class="btn danger" data-act="warn" data-v="${s}">${I.bell}경고 이유 보기</button>` : ''}</div>
        ${es.length || d.sober ? `<button class="linkbtn" data-act="daySheet" data-v="${s}">시간·증상·메모 ›</button>` : ''}</section>`;
    }
    /** 캘린더 칸용: 그날 마신 술을 "마신 병·캔 수만큼" 작은 이미지로 보여 줌(많이 마신 술부터, 0.5병·1.5병은 올림해 1개·2개).
     *  이미지가 4개를 넘으면 3개만 보이고 나머지는 +N. 경고 여부는 아래 점 색으로 */
    function miniDrinks(s, st) {
      const by = new Map();
      store.entriesOf(s).forEach(e => { const o = by.get(e.pid) || { icon: e.icon, g: 0, u: 0 }; o.g += e.g; o.u += e.t === 'ml' ? 1 : (e.qty || 1); by.set(e.pid, o); });
      const all = []; [...by.values()].sort((x, y) => y.g - x.g).forEach(d => { const n = Math.max(1, Math.ceil(d.u - 0.01)); for (let i = 0; i < n; i++) all.push(d.icon); });
      const shown = all.length > 4 ? all.slice(0, 3) : all, more = all.length - shown.length, h = shown.length >= 3 ? 16 : shown.length === 2 ? 20 : 22;
      return `<span class="dk ${st}"><span class="dk-imgs n${shown.length}">${shown.map(ic => img(ic, 1, { h, shadowRx: 0.01 })).join('')}${more > 0 ? `<b class="dk-more">+${more}</b>` : ''}</span><i class="dot ${st}"></i></span>`;
    }
    function cal() {
      const [y, mo] = S.month.split('-').map(Number), r = monthRange(S.month), sm = stats.summarize(store, r);
      const first = new Date(y, mo - 1, 1), last = new Date(y, mo, 0).getDate(), today = calc.todayS();
      let cells = '';
      for (let i = 0; i < first.getDay(); i++) cells += '<span class="cell out"></span>';
      for (let d = 1; d <= last; d++) {
        const s = `${y}-${calc.pad(mo)}-${calc.pad(d)}`, st = store.dayStatus(s);
        const bday = calc.isBirthday(s, store.profile.birthMonth, store.profile.birthDay);
        const mk = st === 'sober' ? `<span class="mk sober">${I.check}</span>` : (st === 'ok' || st === 'warn') ? miniDrinks(s, st) : '';
        cells += `<button class="cell st-${st} ${s === today ? 'today' : ''} ${s === S.sel ? 'sel' : ''}" data-act="day" data-v="${s}" aria-label="${niceDate(s)} ${STATUS_LABEL[st]}${bday ? ' 생일' : ''}">${bday ? `<span class="d bd-heart" title="생일"><svg class="hs" viewBox="0 0 28 24" aria-hidden="true"><path d="M14 22C14 22 2 14.5 2 7.8 2 4.6 4.5 2 7.6 2c2.4 0 4.7 1.400 6.400 3.700C15.700 3.400 18 2 20.400 2 23.500 2 26 4.600 26 7.800 26 14.500 14 22 14 22z" fill="var(--heart-fill)" stroke="var(--heart-line)" stroke-width="1"/></svg><b>${d}</b></span>` : `<span class="d">${d}</span>`}${mk}</button>`;
      }
      return `${topbar()}
        <div class="cal-head"><h2>${y}년 ${mo}월</h2><button class="icon-btn" data-act="mon" data-v="-1" aria-label="이전 달">${I.prev}</button><button class="icon-btn" data-act="mon" data-v="1" aria-label="다음 달">${I.next}</button><span class="sp"></span><button class="pill ghost" data-act="monToday">● 오늘</button></div>
        <div class="stat-chips"><span class="chip-stat"><small>음주</small><b>${sm.drink.length}일</b></span><span class="chip-stat"><small>금주</small><b>${sm.sober.length}일</b></span><span class="chip-stat"><small>순수 알코올</small><b>${r1(sm.total)}g</b></span></div>
        <section class="card cal-card"><div class="wk">${calc.WD.map(w => `<span>${w}</span>`).join('')}</div><div class="grid">${cells}</div>
          <div class="legend"><span><i class="dot ok"></i>기준 이내</span><span><i class="dot warn"></i>경고</span><span class="lg-chk">${I.check}금주(기록 없는 날은 자동)</span></div></section>
        ${S.sel ? dayCard(S.sel) : ''}
        ${backupBanner()}
        ${goalCard()}
        ${weekCard()}
        <div class="disc">${esc(GUIDE.DISCLAIMER)}</div>`;
    }
    /** 이번 주 목표 진행 + 금주 배지 (목표를 정하지 않아도 배지는 보임) */
    function goalCard() {
      const items = stats.goalProgress(store), bd = stats.badges(store), has = items.length || bd.cur || bd.best;
      if (!has) return `<section class="card goal-card"><div class="sp"><h4>주간 목표</h4><p class="sub">주간 목표를 정하면 진행 상황과 금주 배지를 여기서 볼 수 있어요.</p></div><button class="btn soft sm" data-act="tab" data-v="set">목표 정하기</button></section>`;
      const bar = it => { const left = it.max - it.cur; return `<div class="goal ${it.over ? 'bad' : it.met ? 'met' : ''}"><div class="gauge-top"><span>${it.label}</span><b>${it.cur}${it.unit} / ${it.max}${it.unit}</b></div><div class="bar"><i style="width:${it.pct}%"></i></div><small>${it.over ? '목표를 넘었어요. 남은 날은 쉬어 가요' : it.met ? '목표에 도달했어요. 이번 주는 여기까지!' : `목표까지 ${r1(left)}${it.unit} 남았어요`}</small></div>`; };
      const tdd = calc.parse(calc.todayS()), wom = Math.ceil((tdd.getDate() + new Date(tdd.getFullYear(), tdd.getMonth(), 1).getDay()) / 7);
      return `<section class="card goal-card col"><div class="goal-h"><h4>주간 목표</h4><small>${tdd.getMonth() + 1}월 ${wom}주차</small></div>${items.map(bar).join('')}
        <div class="badges">${bd.cur ? `<span class="pill mint sm">금주 ${bd.cur}일째</span>` : ''}${stats.BADGES.map(b => `<span class="badge ${bd.earned.includes(b) ? 'on' : ''}" title="${b}일 연속 금주">${bd.earned.includes(b) ? '🏅' : '○'} ${b}일</span>`).join('')}</div>
        ${bd.next && bd.cur ? `<small class="sub">다음 배지(${bd.next}일)까지 ${bd.left}일 남았어요</small>` : ''}</section>`;
    }
    /** 백업 알림: 이 기기·내 PC에만 저장 중이고 기록이 있으며 일주일 넘게 백업하지 않았을 때 */
    function backupBanner() {
      const b = ctx.backupInfo(); if (!b.due) return '';
      return `<section class="card backup-card"><div class="sp"><b>백업한 지 ${b.days == null ? '오래' : b.days + '일'} 됐어요</b><small>기록이 이 기기에만 있어요. 백업 파일을 내려받아 두면 안전해요.</small></div><button class="btn sm" data-act="export">백업 내보내기</button><button class="btn ghost sm" data-act="snoozeBackup">나중에</button></section>`;
    }
    function weekCard() {
      const w = stats.weekCompare(store), has = w.cur > 0 || w.prev > 0 || w.sober > 0;
      if (!has) return '';
      const today = calc.todayS(), days = Array.from({ length: 7 }, (_, i) => calc.addDays(today, i - 6)), md = d => d.slice(5).replace('-', '.');
      const wc = d => { const st = store.dayStatus(d), g = store.gOf(d), wd = calc.WD[calc.parse(d).getDay()], isT = d === today;
        const inner = st === 'sober' ? `<span class="wc-ck">${I.check}</span>` : (st === 'ok' || st === 'warn') ? `<b>${Math.round(g)}g</b>` : `<span class="wc-none">${isT ? '오늘' : ''}</span>`;
        return `<div class="wc st-${st} ${isT ? 'today' : ''}"><span>${wd}</span>${inner}</div>`; };
      return `<section class="card week-card"><div class="goal-h"><h4>최근 7일</h4><small>${md(days[0])} – ${md(days[6])}</small></div><div class="wc-grid">${days.map(wc).join('')}</div>
        <p class="wc-sum">순수 알코올 <b>${r1(w.cur)}g</b> · 그 앞 7일 ${r1(w.prev)}g${w.pct == null ? '' : ` (${w.pct > 0 ? '+' : ''}${w.pct}%)`} · 금주한 날 <b>${w.sober}일</b></p></section>`;
    }

    /* ---------- 기록하기: 주류 선택 ---------- */
    /** 주종별 4열 타일(시안): 작은 이미지 + 이름 + 도수. 즐겨찾기 별은 오른쪽 위 */
    function pcard(p) {
      const ab = store.effAbv(p), fav = store.fav.includes(p.id);
      return `<div class="pcard pt" data-act="pick" data-v="${p.id}" role="button" tabindex="0"><span class="star ${fav ? 'on' : ''}" data-act="fav" data-v="${p.id}" role="button" aria-label="즐겨찾기">${fav ? '★' : '☆'}</span>${img(store.thumbId(p), 1, { h: SIZE.pt, shadowRx: 9 })}
        <span class="nm">${esc(p.name)}</span><span class="ab ${ab == null ? 'need' : ''}">${ab == null ? '도수 입력' : Number(ab).toFixed(1) + '%'}</span></div>`;
    }
    /** 즐겨찾기·최근 기록 2열 행: 작은 이미지 + 이름 + "16.5% · 360mL" */
    function prow(p) {
      const ab = store.effAbv(p), u = p.units[0], ml = u ? store.effMl(p, u) : null;
      return `<div class="prow" data-act="pick" data-v="${p.id}" role="button" tabindex="0">${img(store.thumbId(p), 1, { h: SIZE.prow, shadowRx: 9 })}<span class="pr-t"><b>${esc(p.name)}</b><small class="${ab == null ? 'need' : ''}">${ab == null ? '도수 입력' : Number(ab).toFixed(1) + '%'}${ml ? ' · ' + ml + 'mL' : ''}</small></span></div>`;
    }
    function rec() {
      const all = store.allProducts(), q = S.q.trim().toLowerCase();
      let body = '';
      const sec = (title, list, more, kind) => list.length ? `<div class="sec-h"><h3>${title}</h3>${more ? `<button data-act="cat" data-v="${more}">더보기 ›</button>` : ''}</div><div class="pgrid ${kind === 'row' ? 'c2' : 'c4'}">${list.map(kind === 'row' ? prow : pcard).join('')}</div>` : '';
      if (q) {
        const list = all.filter(p => (p.name + ' ' + (p.sub || '')).toLowerCase().includes(q));
        body = list.length ? `<div class="pgrid c4">${list.map(pcard).join('')}</div>` : `<div class="empty">검색 결과가 없어요.<br><button class="btn ghost sm" data-act="addCustom">＋ 직접 추가</button></div>`;
      } else if (S.cat !== 'all') {
        body = `<div class="pgrid c4">${all.filter(p => catOf(p) === S.cat).map(pcard).join('')}<button class="pt add" data-act="addCustom"><span class="plus">＋</span><span class="nm">직접 추가</span></button></div>`;
      } else {
        const fav = store.fav.map(store.getProduct).filter(Boolean), rc = store.recent.map(store.getProduct).filter(Boolean).slice(0, 4);
        body = sec('★ 즐겨찾기', fav.slice(0, 8), '', 'row') + sec('최근 기록', rc, '', 'row')
          + `<div class="sec-h"><h3>✨ 내가 추가한 술</h3></div><div class="pgrid c4">${all.filter(p => p.custom).slice(0, 7).map(pcard).join('')}<button class="pt add" data-act="addCustom"><span class="plus">＋</span><span class="nm">직접 추가</span></button></div>`;
        CATS.slice(1).forEach(([k, n]) => { body += sec(`${CAT_EMOJI[k] || ''} ${n}`, all.filter(p => catOf(p) === k).slice(0, k === 'soju' ? 8 : 4), k); });   // 소주는 새로·진로 등이 바로 보이도록 8개(2줄), 나머지는 4개
      }
      const es = store.entriesOf(S.recDate), g = store.gOf(S.recDate);
      return `${topbar()}
        <div class="date-pick"><div class="chips">${[['오늘', 0], ['어제', -1], ['그제', -2]].map(([n, o]) => { const d = calc.addDays(calc.todayS(), o); return `<button class="chip ${S.recDate === d ? 'on' : ''}" data-act="setRecDate" data-v="${d}">${n}</button>`; }).join('')}
            <label class="chip date-chip ${[0, -1, -2].some(o => calc.addDays(calc.todayS(), o) === S.recDate) ? '' : 'on'}">📅 다른 날짜<input type="date" id="dateIn" value="${S.recDate}" max="${calc.todayS()}"></label></div>${S.recDate !== calc.todayS() ? `<div class="past-row"><span class="pill">지난 날짜</span><span>${niceDate(S.recDate)} 기록 중</span></div>` : ''}</div>
        ${es.length || (store.dayOf(S.recDate) && store.dayOf(S.recDate).sober) ? `<div class="today-bar" data-act="daySheet" data-v="${S.recDate}" role="button"><span>이 날 기록 <b>${es.length}건</b> · 순수 알코올 <b>${r1(g)}g</b></span><span class="sp"></span><span>보기 ›</span></div>` : ''}
        ${!es.length && S.recDate === calc.todayS() ? `<div class="card sober-card"><span>오늘 술을 안 마셨나요?</span><button class="btn sm ${store.dayOf(S.recDate) && store.dayOf(S.recDate).sober ? 'ghost' : 'soft'}" data-act="sober" data-v="${S.recDate}">${store.dayOf(S.recDate) && store.dayOf(S.recDate).sober ? '금주 기록 취소' : '금주했어요!'}</button></div>` : ''}
        <label class="search"><span aria-hidden="true">${I.search}</span><input id="q" type="search" placeholder="주류를 검색해 보세요 (예: 참이슬, 카스)" value="${esc(S.q)}" autocomplete="off"></label>
        <div class="chips">${CATS.map(([k, n]) => `<button class="chip ${S.cat === k && !q ? 'on' : ''}" data-act="cat" data-v="${k}">${n}</button>`).join('')}</div>
        ${body}
        `;
    }

    /* ---------- 분량 선택 화면 ---------- */
    function qtyImages(icon, qty, h) {
      const n = Math.floor(qty + 1e-9), rem = qty - n, out = [];
      if (n > 4) return img(icon, 1, { h }) + `<b class="times">×${fmtQty(qty)}</b>`;
      for (let i = 0; i < n; i++) out.push(img(icon, 1, { h }));
      if (rem > 0.01 || n === 0) out.push(img(icon, n === 0 ? qty : rem, { h })); // 1.5병 = 가득 찬 병 + 반쯤 찬 병
      return out.join('');
    }
    function heroPic(dr) {
      const N = dr.numbers(), t = N.unit.t, p = dr.product, icon = store.imageId(p, t === 'ml' ? p.units[0].t : t);
      return t === 'ml' ? img(icon, N.fill, { h: SIZE.hero }) : qtyImages(icon, dr.qty, dr.qty > 2 ? SIZE.heroMany : SIZE.hero);
    }
    /** 입력할 때마다 갱신되는 부분(수량 표시, 히어로 이미지, 기록 버튼 문구) */
    function amountLive(dr) {
      const N = dr.numbers(), t = N.unit.t;
      const main = t === 'ml' ? Math.round(dr.qty) + 'mL' : fmtQty(dr.qty) + TYPE_LABEL[t];
      return {
        val: `<b>${main}</b><span>${N.totalMl ? Math.round(N.totalMl) + 'mL' : '용량을 입력하세요'} · ${N.g != null ? '순수 알코올 ' + r1(N.g) + 'g' : '도수를 입력하세요'}</span>`,
        hero: heroPic(dr),
        btn: `${dr.editId ? '수정하기' : '기록하기'}${N.g != null ? ` (${r1(N.g)}g ${dr.editId ? '' : '추가'})` : ''}`.replace(' )', ')')
      };
    }
    function amount(dr) {
      const N = dr.numbers(), p = dr.product, t = N.unit.t, icon = store.imageId(p, t === 'ml' ? p.units[0].t : t), live = amountLive(dr);
      const sizes = {}; p.units.forEach(x => sizes[x.t] = (sizes[x.t] || 0) + 1);
      const unitChips = p.units.map((x, i) => `<button class="chip ${dr.unitSel === i ? 'on' : ''}" data-act="unit" data-v="${i}">${TYPE_LABEL[x.t]}${sizes[x.t] > 1 && store.effMl(p, x) ? ' ' + store.effMl(p, x) + 'mL' : ''}</button>`).join('') + `<button class="chip ${dr.unitSel === 'ml' ? 'on' : ''}" data-act="unit" data-v="ml">mL</button>`;
      const stBadge = { official: '<span class="badge official">공식 확인</span>', ref: '<span class="badge ref">참고값 · 확인 필요</span>', none: '<span class="badge none">정보 미확인</span>' }[p.custom ? 'none' : p.st];
      const tiles = t === 'ml' ? '' : calc.FRACS.map(f => {
        const on = !dr.customMode && Math.abs(dr.qty - f) < 0.005, ml = N.unitMl ? Math.round(f * N.unitMl) : null;
        const g = N.unitMl && N.abv != null ? calc.gramOf(f * N.unitMl, N.abv) : null;
        return `<button class="tile ${on ? 'on' : ''}" data-act="qty" data-v="${f}"><b>${fmtQty(f)}${TYPE_LABEL[t]}</b><small>${ml ? ml + 'mL' : '용량 입력'}${g != null ? ' · ' + r1(g) + 'g' : ''}</small></button>`;
      }).join('') + `<button class="tile wide ${dr.customMode ? 'on' : ''}" data-act="custom"><b>직접 입력</b><small>${dr.customMode ? '아래 칸에 숫자를 입력하세요' : '1.5병, ¼병처럼 직접 입력'}</small></button>`;
      const step = t === 'ml' ? 50 : 1;
      return `<div class="screen-in">
        <div class="sc-head"><button class="icon-btn x" data-act="closeAmount" aria-label="뒤로">${I.back}</button><span>음주 기록</span></div>
        <div class="live-badge"><span class="pill ${dr.date !== calc.todayS() ? 'warn' : ''}">📅 ${niceDate(dr.date)}에 기록${dr.date !== calc.todayS() ? ' · 지난 날짜' : ''}</span></div>
        <div class="amount-grid"><div class="amount-left">
        <section class="card hero2"><div class="pic" id="heroPic">${live.hero}</div><div class="hero-info"><small>${esc(p.sub || CAT_NAME[p.cat])}</small><h2>${esc(p.name)}</h2><div class="badge-row">${stBadge}</div></div></section>
        <div class="in-grid"><label class="inbox"><span>도수 (%)</span><input id="abvIn" inputmode="decimal" class="${N.abv == null ? 'need' : ''}" value="${dr.abv == null ? '' : dr.abv}" placeholder="입력"></label>
          ${t === 'ml' ? '' : `<label class="inbox"><span>용량 (mL)</span><input id="mlIn" inputmode="decimal" class="${!N.unitMl ? 'need' : ''}" value="${dr.unitMl || ''}" placeholder="입력"></label>`}</div>
        <div class="note">${esc(p.note || '')}${p.src ? ` <a href="${esc(p.src)}" target="_blank" rel="noopener noreferrer">출처</a>` : ''} 제품·출시 시기에 따라 다를 수 있으니 라벨을 확인해 수정해 주세요. 이미지는 실제 제품과 다를 수 있습니다.</div></div>
        <div class="amount-right">
        <div class="amt-title"><h3>마신 양을 선택하세요</h3><p>순수 알코올 양(g)이 자동 환산됩니다</p></div>
        <div class="units">${unitChips}</div>
        ${t === 'ml' ? '' : `<div class="tiles">${tiles}</div>`}
        <div class="stepper"><button data-act="step" data-v="-${step}" aria-label="줄이기">−</button><div class="val" id="val">${live.val}</div><button data-act="step" data-v="${step}" aria-label="늘리기">＋</button></div>
        ${t === 'ml' ? `<label class="field"><span>마신 양 (mL) 직접 입력</span><input id="qtyIn" inputmode="decimal" value="${dr.qty}"></label>` : (dr.customMode ? `<label class="field"><span>마신 양 (${TYPE_LABEL[t]}) 직접 입력</span><input id="qtyIn" inputmode="decimal" value="${r2(dr.qty)}"></label>` : '')}
        <div class="note save-note">✓ 입력한 도수·용량은 이 제품의 기본값으로 <b>자동 저장</b>돼요. 다음에 들어오면 그대로 보여요.</div>
        <div class="tip">${I.info}<p>${esc(GUIDE.SAFE_NOTE)} 이 앱의 안내는 참고용이며 진단이 아닙니다.</p></div></div></div>
      </div>
      <div class="foot"><button class="btn" data-act="saveEntry" id="saveBtn">${live.btn}</button></div>`;
    }

    /* ---------- 시트 ---------- */
    function day(s) {
      const es = store.entriesOf(s), d = store.dayOf(s) || {}, g = store.gOf(s), a = es.length ? store.analyze(s) : null;
      return `<h2>${niceDate(s)}</h2>
        ${es.length ? `<div class="total"><span class="sub">총 순수 알코올</span><b>${r1(g)}g</b><span class="sub">· ${Math.round(es.reduce((x, e) => x + e.ml, 0))}mL</span></div>` : '<div class="empty tight">기록이 없어요.</div>'}
        ${es.map(e => `<div class="ent"><span class="ptile xs">${img(e.icon, 1, { h: SIZE.row, shadowRx: 11 })}</span><div class="t"><b>${esc(e.name)}</b><span>${esc(qtyLabel(e))} · ${Math.round(e.ml)}mL · ${e.abv}% · ${r1(e.g)}g</span></div>
          <button class="btn ghost sm" data-act="editEntry" data-v="${s}|${e.id}">수정</button><button class="btn danger sm" data-act="delEntry" data-v="${s}|${e.id}">삭제</button></div>`).join('')}
        ${photoBlock(s)}
        ${a && a.level === 'warn' ? `<div class="alert"><h3>⚠ 건강 위험 안내</h3><div class="alert-txt">${a.reasons.map(r => esc(r.text)).join('<br>')}</div><div class="alert-cnt">${(() => { const x = GUIDE.advise({ monthWarn: stats.summarize(store, stats.periodRange('month', 0, s)).warn, yearWarn: stats.summarize(store, stats.periodRange('year', 0, s)).warn }); return `이번 달 ${x.monthWarn}회 · 올해 ${x.yearWarn}회 경고`; })()}</div><button class="btn sm danger mt8" data-act="warn" data-v="${s}">자세히 보기</button></div>` : ''}
        ${a && a.level !== 'warn' ? `<div class="disc">현재 기준에서는 경고 조건에 해당하지 않지만, 음주량이 적다고 건강 위험이 없다는 뜻은 아닙니다. ${esc(GUIDE.SAFE_NOTE)}</div>` : ''}
        <div class="row gap8 mt12"><button class="btn" data-act="addTo" data-v="${s}">＋ 술 추가</button>
          ${!es.length && s === calc.todayS() ? `<button class="btn ghost" data-act="sober" data-v="${s}">${d.sober ? '금주 기록 취소' : '오늘 금주로 바로 기록'}</button>` : ''}</div>
        ${es.length || d.sober ? `<h3 class="h-sm">하루 정보 (선택)</h3>
          <div class="two"><label class="field"><span>시작 시간</span><input type="time" data-f="start" value="${esc(d.start || '')}"></label><label class="field"><span>종료 시간</span><input type="time" data-f="end" value="${esc(d.end || '')}"></label></div>
          <div class="field"><span>음주 후 컨디션·증상</span><div class="sym">${GUIDE.SYMPTOMS.map(x => `<button class="chip ${(d.cond || []).includes(x.k) ? 'on' : ''}" data-act="sym" data-v="${s}|${x.k}">${esc(x.label)}</button>`).join('')}</div></div>
          <label class="field"><span>메모</span><textarea data-f="memo" placeholder="오늘의 한 줄">${esc(d.memo || '')}</textarea></label>` : ''}
        <div class="disc">${esc(GUIDE.DISCLAIMER)}</div>`;
    }
    function warn(s, fresh) {
      const a = store.analyze(s), mo = stats.summarize(store, stats.periodRange('month', 0, s)), yr = stats.summarize(store, stats.periodRange('year', 0, s));
      const adv = GUIDE.advise({ monthWarn: mo.warn, yearWarn: yr.warn, monthDrink: mo.drink.length });
      return `<h2 class="t-red">⚠ ${fresh ? '기록이 저장됐어요 · ' : ''}건강 위험 안내</h2><div class="sub">${niceDate(s)} · 순수 알코올 ${r1(store.gOf(s))}g · 최근 7일 합계 ${r1(store.weekSum(s))}g</div>
        ${a.emergency ? `<div class="alert"><h3>⚠ 즉시 도움이 필요할 수 있어요</h3><div class="alert-txt lh">${esc(GUIDE.EMERGENCY)}</div></div>` : ''}
        <div class="risk-hero t${adv.tier}"><span class="rh-badge">${esc(adv.label)}</span><h3>${esc(adv.headline)}</h3>
          <div class="rh-stats"><div><b>${adv.monthWarn}</b><small>이번 달 경고</small></div><div><b>${adv.yearWarn}</b><small>올해 누적 경고</small></div><div><b>${adv.monthDrink}</b><small>이번 달 음주일</small></div></div></div>
        <div class="alert"><h3>경고가 발생한 이유</h3><ul>${a.reasons.map(r => `<li>${esc(r.text)}</li>`).join('')}</ul></div>
        <h3 class="h-sm">음주가 몸에 미치는 위험</h3>
        <div class="risk-grid">${GUIDE.RISKS.map(x => `<div class="risk-card"><span>${x.icon}</span><div><b>${esc(x.title)}</b><p>${esc(x.text)}</p><small class="paper">📄 ${x.papers.map(k => esc(GUIDE.PAPERS[k].short)).join(' · ')}</small></div></div>`).join('')}</div>
        ${store.weekSum(s) > 100 ? `<div class="paper-note">📄 최근 7일 합계 ${r1(store.weekSum(s))}g은 연구에서 쓰는 주 100g 기준을 넘었어요. 넘길수록 뇌졸중 위험이 커지고 기대수명이 줄어드는 경향이 있어요 (${esc(GUIDE.PAPERS.wood.short)}).</div>` : ''}
        <h3 class="h-sm">지금 권장하는 행동</h3><ol class="act-list">${adv.actions.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
        <details class="more"><summary>판단 기준·출처 보기</summary>
          <ul class="crit">${a.reasons.filter(r => r.basis).map(r => `<li>${esc(r.basis)}</li>`).join('')}<li>경고 횟수 단계(이번 달 2회·4회, 올해 12회)는 앱 자체 규칙이며 공식 기준이 아닙니다. 위험 설명의 출처: ${esc(GUIDE.RISK_SRC)}</li></ul>
          <div class="src">${srcList(GUIDE.SOURCES)}</div>
          <h4 class="h-sm">참고 논문</h4><ul class="papers">${Object.keys(GUIDE.PAPERS).map(k => { const p = GUIDE.PAPERS[k]; return `<li><b>${esc(p.short)}</b> — ${esc(p.find)}<br><span class="sub">${esc(p.cite)} <a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">원문</a></span></li>`; }).join('')}</ul><div class="sub">${esc(GUIDE.PAPER_NOTE)}</div></details>
        <div class="disc">${esc(GUIDE.DISCLAIMER)}</div>
        <div class="sheet-foot"><button class="btn block" data-act="closeSheet">확인했어요</button></div>`;
    }
    function custom() {
      return `<h2>제품 직접 추가</h2><div class="note">목록에 없는 제품의 이름, 용량, 도수를 입력해 주세요. 값은 이 기기(또는 내 서버)에만 저장됩니다.</div>
        <label class="field"><span>제품명</span><input id="cName" maxlength="30"></label>
        <div class="field"><span>종류</span><div class="chips">${['soju', 'beer', 'makgeolli', 'wine', 'whisky', 'highball', 'etc'].map(k => `<button class="chip ${k === 'etc' ? 'on' : ''}" data-act="cCat" data-v="${k}">${CAT_NAME[k]}</button>`).join('')}</div></div>
        <div class="field"><span>기본 단위</span><div class="chips">${['bottle', 'can', 'glass'].map(k => `<button class="chip ${k === 'bottle' ? 'on' : ''}" data-act="cUnit" data-v="${k}">${TYPE_LABEL[k]}</button>`).join('')}</div></div>
        <div class="two"><label class="field"><span>한 단위 용량 (mL)</span><input id="cMl" inputmode="decimal"></label><label class="field"><span>도수 (%)</span><input id="cAbv" inputmode="decimal"></label></div>
        <button class="btn" data-act="saveCustom">추가하고 기록하기</button>`;
    }

    /* ---------- 통계 기간 선택(달력): 몇 년 전 기록도 찾아가 볼 수 있음 ---------- */
    function rangePicker() {
      const P = S.pick, kind = S.statP, today = calc.todayS(), ty = +today.slice(0, 4), tm = +today.slice(5, 7), cur = stats.periodRange(kind, S.statOff);
      const days = store.raw().days, hasD = {}, hasM = {}, hasY = {};
      Object.keys(days).forEach(d => { if ((days[d].entries || []).length) { hasD[d] = 1; hasM[d.slice(0, 7)] = 1; hasY[d.slice(0, 4)] = 1; } });
      const dot = k => k ? '<i class="dot ok pk-dot"></i>' : '';
      const head = t => `<h2>${t}</h2><div class="sub">● 표시는 음주 기록이 있는 ${kind === 'year' ? '해' : kind === 'month' ? '달' : '날'}이에요</div>`;
      const foot = `<div class="row gap8 mt12"><button class="btn ghost sm" data-act="pickToday">${kind === 'week' ? '이번 주' : kind === 'month' ? '이번 달' : '올해'}로</button><button class="btn ghost sm" data-act="closeSheet">닫기</button></div>`;
      if (kind === 'year') {
        const minY = Math.min(ty - 5, ...Object.keys(hasY).map(Number)), ys = []; for (let y = ty; y >= minY; y--) ys.push(y);
        return head('연도 선택') + `<div class="pick-grid">${ys.map(y => `<button class="pick-btn ${String(y) === cur.from.slice(0, 4) ? 'on' : ''}" data-act="pickYearSel" data-v="${y}">${y}년${dot(hasY[y])}</button>`).join('')}</div>` + foot;
      }
      if (kind === 'month') {
        return head('월 선택') + `<div class="pick-nav"><button class="icon-btn" data-act="pickNav" data-v="-1" aria-label="이전 해">${I.prev}</button><b>${P.y}년</b><button class="icon-btn" data-act="pickNav" data-v="1" aria-label="다음 해" ${P.y >= ty ? 'disabled' : ''}>${I.next}</button></div>
          <div class="pick-grid">${Array.from({ length: 12 }, (_, i) => i + 1).map(m => { const ym = `${P.y}-${calc.pad(m)}`, fut = P.y > ty || (P.y === ty && m > tm); return `<button class="pick-btn ${ym === cur.from.slice(0, 7) ? 'on' : ''}" data-act="pickMonth" data-v="${ym}" ${fut ? 'disabled' : ''}>${m}월${dot(hasM[ym])}</button>`; }).join('')}</div>` + foot;
      }
      // 주: 달력에서 아무 날이나 누르면 그 날이 속한 주(일~토)로 이동
      const first = new Date(P.y, P.m - 1, 1), last = new Date(P.y, P.m, 0).getDate(); let cells = '';
      for (let i = 0; i < first.getDay(); i++) cells += '<span class="cell out"></span>';
      for (let d = 1; d <= last; d++) { const s = `${P.y}-${calc.pad(P.m)}-${calc.pad(d)}`, inr = s >= cur.from && s <= cur.to; cells += `<button class="cell pk ${inr ? 'sel' : ''} ${s === today ? 'today' : ''}" data-act="pickDay" data-v="${s}" ${s > today ? 'disabled' : ''}><span class="d">${d}</span>${dot(hasD[s])}</button>`; }
      return head('주 선택 · 날짜를 누르세요') + `<div class="pick-nav"><button class="icon-btn" data-act="pickNav" data-v="-1" aria-label="이전 달">${I.prev}</button><b>${P.y}년 ${P.m}월</b><button class="icon-btn" data-act="pickNav" data-v="1" aria-label="다음 달" ${P.y > ty || (P.y === ty && P.m >= tm) ? 'disabled' : ''}>${I.next}</button></div>
        <div class="wk">${calc.WD.map(w => `<span>${w}</span>`).join('')}</div><div class="grid">${cells}</div>` + foot;
    }

    /* ---------- 통계 ---------- */
    /** 지난 기간과 비교: 항목마다 지난 기간(회색) vs 이번 기간(색) 막대 + 늘었는지·줄었는지 한 줄 */
    function compareCard(rows, prevName, hasPrev) {
      if (!hasPrev) return `<div class="empty tight">${prevName} 기록이 없어 비교할 수 없어요.</div>`;
      return rows.map(x => {
        const diff = Math.round((x.cur - x.prev) * 10) / 10, dir = diff === 0 ? 'same' : diff > 0 ? 'up' : 'down';
        const good = diff === 0 ? '' : (dir === 'up') === !!x.moreIsGood ? 'good' : 'bad', pct = x.prev ? Math.round(Math.abs(diff) / x.prev * 100) : null;
        const word = diff === 0 ? '변화 없음' : `${dir === 'up' ? '▲ +' : '▼ −'}${Math.abs(diff)}${x.unit}${pct != null ? ' (' + pct + '%)' : ''}`;
        let bar;
        if (dir === 'down') bar = `<i class="s-dec ${good}" style="width:${Math.max(2, x.cur / x.prev * 100)}%"></i>`;
        else if (dir === 'up') { const pp = Math.min(100, x.prev / x.cur * 100); bar = `<i class="s-prev" style="width:${pp}%"></i><i class="s-inc ${good}" style="width:${Math.max(2, 100 - pp)}%"></i>`; }
        else bar = `<i class="s-prev" style="width:100%"></i>`;
        return `<div class="cmp2"><div class="cmp2-top"><div class="cmp2-l"><b>${x.label}</b><small>${x.prev}${x.unit} → ${x.cur}${x.unit}</small></div><span class="cmp2-p ${good || 'same'}">${word}</span></div><div class="cmp2-track">${bar}</div></div>`;
      }).join('');
    }
    function lineChart(pts) {
      const W = 340, H = 130, mx = Math.max(10, ...pts.map(p => p.v)) * 1.15, n = pts.length, X = i => 16 + i * (W - 32) / Math.max(1, n - 1), Y = v => H - 22 - (H - 34) * v / mx;
      const c = tok('--chart-line', '#2f6b4f'), txt = tok('--chart-text', '#5a645d'), line = pts.map((p, i) => X(i) + ',' + Y(p.v)).join(' ');
      return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="주간 음주량 변화 선그래프"><polygon points="${X(0)},${H - 22} ${line} ${X(n - 1)},${H - 22}" fill="${c}" opacity=".08"/><polyline points="${line}" fill="none" stroke="${c}" stroke-width="2.400" stroke-linejoin="round" stroke-linecap="round"/>
        ${pts.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.v)}" r="3.400" fill="#fff" stroke="${c}" stroke-width="2"/>${i % 2 === 0 || n < 7 ? `<text x="${X(i)}" y="${H - 6}" font-size="9" fill="${txt}" text-anchor="middle">${p.lab}</text>` : ''}`).join('')}</svg>`;
    }
    function statsView() {
      const r = stats.periodRange(S.statP, S.statOff), s = stats.summarize(store, r), ps = stats.summarize(store, stats.periodRange(S.statP, S.statOff - 1));
      const lim = GUIDE.thresholds(store.profile), today = calc.todayS();
      const delta = stats.changePct(s.total, ps.total), prevName = S.statP === 'week' ? '지난주' : S.statP === 'month' ? '지난달' : '작년';
      const wk = stats.weeklySeries(store, 12).map(p => ({ v: p.v, lab: (calc.parse(p.end).getMonth() + 1) + '/' + calc.parse(p.end).getDate() }));
      const prods = Object.values(s.byProd).sort((a, b) => b.g - a.g).slice(0, 3), mxp = prods[0] ? prods[0].g : 1;
      const rate = s.days.length ? Math.round(s.drink.length / s.days.length * 100) : 0;
      const elapsed = s.days.filter(d => d <= today).length, cm = GUIDE.periodComment({ now: S.statOff === 0, kind: S.statP, label: r.label, elapsedDays: elapsed, drinkDays: s.drink.length, soberDays: s.sober.length, total: s.total, warnDays: s.warn, abvAvg: s.abvAvg, th: lim });
      const hasPrev = ps.drink.length > 0 || ps.sober.length > 0, curName = S.statOff === 0 ? (S.statP === 'week' ? '이번 주' : S.statP === 'month' ? '이번 달' : '올해') : '선택 기간';
      const rows = [{ label: '순수 알코올', cur: r1(s.total), prev: r1(ps.total), unit: 'g' }, { label: '마신 날', cur: s.drink.length, prev: ps.drink.length, unit: '일' }, { label: '경고', cur: s.warn, prev: ps.warn, unit: '회' }, { label: '금주한 날', cur: s.sober.length, prev: ps.sober.length, unit: '일', moreIsGood: true }].map(x => Object.assign(x, { curName }));
      const trend = !hasPrev ? '' : ps.total ? `${prevName}보다 순수 알코올 ${delta === 0 ? '변화 없음' : (delta > 0 ? '+' : '−') + Math.abs(delta) + '%'}` : `${prevName}에는 마신 기록이 없어요`;
      const kpi = (label, val, unit, cls) => `<div class="kpi ${cls}"><small>${label}</small><b>${val}${unit ? `<em>${unit}</em>` : ''}</b></div>`;
      return `${topbar()}
        <section class="card stat-top">
          <div class="st-nav"><button class="icon-btn" data-act="statOff" data-v="-1" aria-label="이전">${I.prev}</button><button class="range-label" data-act="rangePick" aria-label="기간 선택 달력 열기">${I.cal}${r.label}<small class="rl-hint">달력 열기 ▾</small></button><button class="icon-btn" data-act="statOff" data-v="1" aria-label="다음" ${S.statOff >= 0 ? 'disabled' : ''}>${I.next}</button></div>
          <div class="seg">${[['week', '주'], ['month', '월'], ['year', '년']].map(([k, n]) => `<button class="${S.statP === k ? 'on' : ''}" data-act="statP" data-v="${k}">${n}</button>`).join('')}</div>
          <div class="st-sum tone-${cm.tone}"><p class="cmt">${esc(cm.text)}</p>${trend ? `<small class="sub">${esc(trend)}${s.abvAvg != null ? ` · 평균 도수 ${r1(s.abvAvg)}%` : ''}</small>` : (s.abvAvg != null ? `<small class="sub">평균 도수 ${r1(s.abvAvg)}%</small>` : '')}</div>
        </section>
        <div class="kpis four">${kpi('음주 횟수', s.drink.length, '회', 'k-blue')}${kpi('순수 알코올', r1(s.total), 'g', 'k-amber')}${kpi('경고', s.warn, '회', 'k-red')}${kpi('금주 기록', s.sober.length, '일', 'k-sober')}</div>
        <div class="stat-grid"><section class="card"><div class="cmp-title"><h3 class="card-h">${prevName}과 비교</h3>${hasPrev ? `<small>${prevName} → ${curName}</small>` : ''}</div>${compareCard(rows, prevName, hasPrev)}</section>
        <section class="card"><h3 class="card-h">음주 습관 변화 추이</h3><p class="card-p">최근 12주, 7일 합계(g)</p>${lineChart(wk)}</section>
        <section class="card"><h3 class="card-h">자주 마신 제품 TOP 3</h3>${prods.length ? prods.map((p, i) => `<div class="top2"><span>${i + 1}. ${esc(p.name)}</span><small>${p.n}회 · ${r1(p.g)}g</small></div>`).join('') : '<div class="empty tight">이 기간에 기록이 없어요.</div>'}</section></div>
        <div class="disc">기록하지 않은 날은 첫 기록일 이후부터 자동으로 금주일로 계산해요(오늘은 하루가 끝나야 반영). 마신 날을 기록하지 않으면 금주로 잘못 집계될 수 있어요.</div>`;
    }

    /* ---------- 리포트 ---------- */
    function report() {
      const ym = calc.todayS().slice(0, 7), r = stats.periodRange('month', 0), s = stats.summarize(store, r), ps = stats.summarize(store, stats.periodRange('month', -1));
      const today = calc.todayS(), w = stats.weekCompare(store, today), lim = GUIDE.thresholds(store.profile), st = store.streak(today), sober = stats.soberStreak(store, today);
      const rep = GUIDE.report({ month: s, weekG: w.cur, profile: store.profile, streak: st }), delta = stats.changePct(s.total, ps.total);
      const kpi = (label, val, unit, tag, ic, cls) => `<div class="kpi big ${cls || ''}"><div class="kpi-top"><small>${label}</small><span class="kic">${I[ic]}</span></div><b>${val}</b>${unit ? `<em>${unit}</em>` : ''}${tag ? `<span class="pill sm ${cls || ''}">${tag}</span>` : ''}</div>`;
      return `${topbar()}
        <div class="page-head"><div><small>건강 모니터링 분석</small><h1>월간 건강 리포트</h1><p class="sub">${r.label}의 기록을 분석했어요</p></div></div>
        <section class="card summary"><span class="round lg">${I.leaf}</span><div><small class="pill mint sm">${r.label} 요약</small><h3>${esc(rep.headline)}</h3><p>${esc(rep.body)}</p></div></section>
        <div class="muted-h">주요 지표 요약 <small>${r.from.replace(/-/g, '.')} ~ ${r.to.replace(/-/g, '.')}</small></div>
        <div class="kpis">${kpi('이번 달 순수 알코올', r1(s.total), 'g', delta == null ? '' : `전월 대비 ${delta > 0 ? '+' : ''}${delta}%`, 'drop')}
          ${kpi('최근 7일 합계', r1(w.cur), 'g', w.cur > lim.weekG ? '주간 참고 기준 초과' : '주간 참고 기준 이내', 'day', w.cur > lim.weekG ? 'warn' : '')}
          ${kpi('음주일 / 경고', `${s.drink.length}<small class="slash">일 / ${s.warn}회</small>`, '', '', 'glass', s.warn ? 'warn' : '')}
          ${kpi('현재 연속 금주', sober, '일째', sober ? '기록 없는 날 포함' : '', 'leaf')}</div>
        <section class="card"><h3 class="card-h">몸에 미치는 영향 <small>공식 지침 기반 참고 정보</small></h3>${GUIDE.TOPICS.map(t => `<div class="topic"><div class="em">${t.emoji}</div><div><h4>${esc(t.title)}</h4><p>${esc(t.text)}</p>${rep.notes[t.k] ? `<p class="topic-note">${esc(rep.notes[t.k])}</p>` : ''}</div></div>`).join('')}</section>
        <section class="card"><h3 class="card-h">음주 판단 기준</h3><p class="card-p">현재 설정: ${esc(lim.label)}</p><ul class="crit">${GUIDE.CRITERIA.map(c => `<li>${esc(c.text)} <span class="sub">(${esc(c.org)}${c.year ? ', ' + esc(c.year) : ''})</span></li>`).join('')}</ul></section>
        <section class="card"><h3 class="card-h">출처</h3><div class="src">${srcList(GUIDE.SOURCES)}</div></section>
        <div class="disc">${esc(GUIDE.DISCLAIMER)}</div>`;
    }

    /* ---------- 설정 ---------- */
    function settings() {
      const pf = store.profile, info = ctx.storageInfo();
      const sexLabel = { female: '여성', male: '남성' }[pf.sex] || '', ageNow = calc.ageFrom(pf.birthYear, pf.birthMonth, pf.birthDay) || pf.age;
      return `${topbar()}
        ${accountCard()}
        <section class="card"><h3 class="card-h">화면 테마</h3><div class="note">이 기기에서만 적용돼요.</div>
          <div class="seg">${[['light', '라이트'], ['dark', '다크']].map(([k, n]) => `<button class="${ctx.theme() === k ? 'on' : ''}" data-act="theme" data-v="${k}">${n}</button>`).join('')}</div></section>
        <section class="card"><h3 class="card-h">화면 크기</h3><div class="note">우측 상단 "가" 버튼으로도 바꿀 수 있어요.</div>${scaleChips()}</section>
        <section class="card"><div class="card-h-row"><h3 class="card-h">내 정보</h3><small class="ci">${[sexLabel, ageNow ? '만 ' + ageNow + '세' : ''].filter(Boolean).join(' · ')}</small></div><div class="note">${ctx.cloud && ctx.cloud.loggedIn ? '이 정보는 내 계정(클라우드)에 저장됩니다. <b>친구에게는 성별 설정만 보이고, 나이·생일·임신 설정은 공유되지 않습니다.</b>' : '이 정보는 이 기기(또는 내 서버)에만 저장되며 외부로 전송되지 않습니다.'} 선택하지 않으면 더 낮은(보수적인) 기준을 사용합니다.</div>
          <div class="field"><span>성별</span><div class="seg">${[['female', '여성'], ['male', '남성'], ['unset', '선택 안 함']].map(([k, n]) => `<button class="${pf.sex === k ? 'on' : ''}" data-act="sex" data-v="${k}">${n}</button>`).join('')}</div></div>
          ${birthFields(pf)}
          <label class="chk"><input type="checkbox" id="pregIn" ${pf.pregnant ? 'checked' : ''}> 임신 중이거나 임신을 계획 중입니다</label></section>
        <section class="card"><h3 class="card-h">주간 목표 <small>비워 두면 목표 없음</small></h3><div class="note">이번 주(일~토) 기준으로 캘린더에 진행 막대가 나와요. 숫자는 내가 정하는 값이에요.</div>
          <div class="two"><label class="field"><span>음주일 (일/주, 0~7)</span><input id="goalDays" inputmode="numeric" value="${store.goals.weekDays == null ? '' : store.goals.weekDays}" placeholder="예: 2"></label>
          <label class="field"><span>순수 알코올 (g/주)</span><input id="goalG" inputmode="numeric" value="${store.goals.weekG == null ? '' : store.goals.weekG}" placeholder="예: 100"></label></div></section>
        <section class="card"><h3 class="card-h">제품 값 초기화</h3><div class="note">기록할 때 수정해서 저장한 도수·용량을 모두 기본값으로 되돌립니다. (과거 기록은 바뀌지 않습니다.)</div><button class="btn ghost" data-act="resetOv">수정한 제품 값 초기화</button></section>
        <section class="card"><h3 class="card-h">직접 추가한 제품 (${store.custom.length})</h3>${store.custom.map(c => `<div class="ent"><div class="t"><b>${esc(c.name)}</b><span>${esc(CAT_NAME[c.cat] || '')} · ${c.abv}%</span></div><button class="btn danger sm" data-act="delCustom" data-v="${c.id}">삭제</button></div>`).join('') || '<div class="note">없음</div>'}</section>
        <section class="card"><h3 class="card-h">데이터</h3><div class="note">저장 위치: <b>${info.mode === 'cloud' ? '내 계정(클라우드)' : info.mode === 'remote' ? '내 PC의 서버 (server/data/db.json)' : '이 브라우저(localStorage)'}</b>.${info.mode === 'cloud' ? '' : ' 외부로 전송되지 않습니다.'} 다른 곳으로 옮기려면 백업 파일을 사용하세요. <b>사진은 백업 파일에 들어가지 않습니다</b>(${info.mode === 'cloud' ? '계정에 따로 보관돼요' : '이 브라우저에만 있어서 브라우저 데이터를 지우면 사라져요'}).</div>
          <div class="row gap8 wrap"><button class="btn ghost sm" data-act="export">백업 내보내기</button><label class="btn ghost sm pointer">백업 가져오기<input type="file" id="importIn" accept="application/json" hidden></label><button class="btn danger sm" data-act="wipe">전체 삭제</button></div></section>
        <section class="card"><h3 class="card-h">이미지·정보 안내</h3><div class="note">이미지가 없는 제품은 임시로 직접 그린 일러스트를 보여 줍니다. 용량·도수는 2026-11-27 조사한 참고값이며 제조사 공식 값이 아닌 항목이 많으니 라벨을 확인해 수정해 주세요.</div></section>
        <div class="disc">${esc(GUIDE.DISCLAIMER)}</div>`;
    }

    /* ---------- 화면 크기 (우측 상단 "가") ---------- */
    const SCALES = [[0.9, '작게'], [1, '보통'], [1.15, '크게'], [1.3, '아주 크게']];
    const scaleChips = () => `<div class="scale-row">${SCALES.map(([v, n], i) => `<button class="scale-opt ${ctx.scale() === v ? 'on' : ''}" data-act="scale" data-v="${v}"><span class="sz" style="font-size:${13 + i * 4}px">가</span><small>${n}</small></button>`).join('')}</div>`;
    const scaleSheet = () => `<h2>화면 크기</h2><div class="sub">글자와 버튼이 함께 커지거나 작아져요. 이 기기에서만 적용돼요.</div>${scaleChips()}<div class="row gap8 mt12"><button class="btn ghost sm" data-act="scale" data-v="1">원래대로</button><button class="btn ghost sm" data-act="closeSheet">닫기</button></div>`;

    /** 생년월일(선택): 년도를 고르면 나이가 계산되고, 월·일까지 고르면 생일이 달력에 🎂로 표시됨 */
    function birthFields(pf) {
      const y0 = +calc.todayS().slice(0, 4), opt = (v, cur, label) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${label}</option>`;
      const years = '<option value="">년도</option>' + Array.from({ length: y0 - 1919 }, (_, i) => y0 - i).map(y => opt(y, pf.birthYear, y + '년')).join('');
      const months = '<option value="">월</option>' + Array.from({ length: 12 }, (_, i) => i + 1).map(m => opt(m, pf.birthMonth, m + '월')).join('');
      const days = '<option value="">일</option>' + Array.from({ length: 31 }, (_, i) => i + 1).map(d => opt(d, pf.birthDay, d + '일')).join('');
      const age = calc.ageFrom(pf.birthYear, pf.birthMonth, pf.birthDay), hasBd = pf.birthMonth && pf.birthDay;
      const hint = age ? `만 ${age}세${hasBd ? ' · 생일에는 달력에 하트(♥)로 표시돼요' : ' · 월·일까지 고르면 생일이 달력에 하트로 표시돼요'}` : (pf.age ? `이전에 입력한 나이: ${esc(pf.age)}세 · 년도를 고르면 바뀌어요` : '년도를 고르면 나이가 계산되고, 월·일까지 고르면 생일이 달력에 하트(♥)로 표시돼요');
      return `<div class="field"><span>생년월일 (선택)</span><div class="birth-row"><select id="birthY" aria-label="태어난 해">${years}</select><select id="birthM" aria-label="태어난 달">${months}</select><select id="birthD" aria-label="태어난 날">${days}</select></div><small class="sub">${hint}</small></div>`;
    }

    /* ---------- 첫 실행: ① 로그인(선택) → ② 내 정보. 한 번 끝내면 다시 묻지 않음 ---------- */
    function onboard() {
      const pf = store.profile, step = ctx.onboardStep(), inv = ctx.pendingInvite();
      if (step === 'login') return `<div class="onboard"><div class="ob-top"><span class="ob-logo">${I.leaf}</span><span class="ob-step">1 / 2</span></div><h1>드링크 밸런스에 오신 걸 환영해요</h1>
        <p class="sub">로그인하면 기록과 사진이 내 계정에 안전하게 보관되고 친구와 공유할 수 있어요. 처음 한 번만 하면 돼요.</p>${inv ? `<div class="note">친구 초대를 받으셨네요(코드 ${esc(inv)}). 로그인하면 이어서 친구 요청을 보낼 수 있어요.</div>` : ''}
        <label class="field"><span>이메일</span><input id="emailIn" type="email" autocomplete="email" placeholder="you@example.com"></label>
        <label class="field"><span>비밀번호 (6자 이상)</span><input id="pwIn" type="password" autocomplete="current-password"></label>
        <div class="row gap8"><button class="btn" data-act="login">로그인</button><button class="btn ghost" data-act="signup">새로 가입</button></div>
        <button class="linkbtn" data-act="obSkip">로그인 없이 이 기기에서만 쓰기 ›</button></div>`;
      return `<div class="onboard"><div class="ob-top">${ctx.cloud && ctx.cloud.configured && !ctx.cloud.loggedIn ? `<button class="icon-btn" data-act="obBack" aria-label="뒤로">${I.back}</button>` : `<span class="ob-logo">${I.leaf}</span>`}<span class="ob-step">${ctx.cloud && ctx.cloud.configured ? '2 / 2' : '시작하기 전에'}</span></div><h1>내 정보를 알려 주세요</h1>
        <p class="sub">음주 위험 기준(하루·주간 참고 기준)을 나에게 맞추는 데만 써요. 모두 선택이고, 나중에 설정에서 바꿀 수 있어요.</p>
        <div class="field"><span>성별</span><div class="chips">${[['female', '여성'], ['male', '남성'], ['unset', '선택 안 함']].map(([k, n]) => `<button class="chip ${pf.sex === k ? 'on' : ''}" data-act="sex" data-v="${k}">${n}</button>`).join('')}</div></div>
        ${birthFields(pf)}
        ${pf.sex !== 'male' ? `<label class="chk"><input type="checkbox" id="pregIn" ${pf.pregnant ? 'checked' : ''}> 임신 중이거나 임신을 계획 중입니다</label>` : ''}
        <div class="note">${ctx.cloud && ctx.cloud.loggedIn ? '이 정보는 내 계정에 저장돼요. 친구에게는 성별만 보이고, 나이·생일·임신 정보는 공유되지 않아요.' : '이 정보는 이 기기에만 저장돼요.'}</div>
        <button class="btn block" data-act="obDone">시작하기</button></div>`;
    }

    /* ---------- 계정·친구 (클라우드) ---------- */
    function accountCard() {
      const c = ctx.cloud;
      if (!c || !c.configured) return '<section class="card"><div class="card-h-row"><h3 class="card-h">친구 추가</h3><button class="plus-btn" data-act="shareInvite" aria-label="친구 초대 링크 보내기" title="친구 초대 링크 보내기">＋</button></div><div class="note">＋ 버튼으로 앱 링크를 친구에게 보낼 수 있어요. 클라우드 연결이 아직 설정되지 않아, 로그인과 친구 기록 보기는 연결 후에 쓸 수 있어요.</div></section>';
      if (!c.loggedIn) return `<section class="card"><div class="card-h-row"><h3 class="card-h">친구 추가</h3><button class="plus-btn" data-act="shareInvite" aria-label="친구 초대 링크 보내기" title="친구 초대 링크 보내기">＋</button></div><div class="note">＋ 버튼으로 앱 링크를 친구에게 보낼 수 있어요. 로그인하면 기록과 사진이 내 계정(클라우드)에 보관되고, 친구에게 <b>기록·메모·컨디션·사진·성별 설정</b>이 보여요. 임신·나이·생일 설정은 공유되지 않아요. 로그인하지 않으면 지금처럼 이 기기에만 저장돼요.</div>
        <label class="field"><span>이메일</span><input id="emailIn" type="email" autocomplete="email" placeholder="you@example.com"></label>
        <label class="field"><span>비밀번호 (6자 이상)</span><input id="pwIn" type="password" autocomplete="current-password"></label>
        <div class="row gap8"><button class="btn sm" data-act="login">로그인</button><button class="btn ghost sm" data-act="signup">새로 가입</button></div></section>`;
      const p = S.acct.profile || {}, hasStash = (() => { try { return !!root.localStorage.getItem(DB.api.BACKUP_KEY); } catch (e) { return false; } })();
      return `<section class="card"><div class="card-h-row"><h3 class="card-h">친구 추가</h3><button class="plus-btn" data-act="shareInvite" aria-label="친구 초대 링크 보내기" title="친구 초대 링크 보내기">＋</button></div><div class="note">＋ 버튼을 누르면 <b>내 친구 코드가 담긴 초대 링크</b>를 보낼 수 있어요. 로그인: <b>${esc(c.session.user.email)}</b></div>
        <div class="field"><span>내 친구 코드 (친구에게 알려 주세요)</span><div class="fcode-row"><b class="fcode">${esc(p.friend_code || '불러오는 중…')}</b><button class="btn ghost sm" data-act="copyCode">복사</button></div></div>
        <label class="field"><span>표시 이름 (친구에게 보이는 이름)</span><input id="nameIn" maxlength="20" value="${esc(p.display_name || '')}" placeholder="예: 민수"></label>
        <div class="row gap8 wrap"><button class="btn sm" data-act="saveName">이름 저장</button><button class="btn soft sm" data-act="friendsTab">👥 친구 보기</button><button class="btn ghost sm" data-act="logout">로그아웃</button>${hasStash ? '<button class="btn ghost sm" data-act="exportStash">이 기기 기록 내려받기</button>' : ''}</div></section>`;
    }
    const STAT_ICON = { ok: '', warn: '⚠ ', sober: '✔ ', none: '' };
    function friendDays(fs, ym) {
      const r = monthRange(ym), days = stats.daysIn(r).filter(d => fs.isRecorded(d) || fs.photosOf(d).length).reverse();
      if (!days.length) return '<div class="empty tight">이 달에는 기록이 없어요.</div>';
      return days.map(d => {
        const es = fs.entriesOf(d), day = fs.dayOf(d) || {}, st = fs.dayStatus(d), owner = S.fr.view.id;
        return `<section class="card fday"><div class="day-head"><div class="sp"><h3>${niceDate(d)}</h3></div><span class="pill st-${st}">${STAT_ICON[st]}${STATUS_LABEL[st]}</span></div>
          ${es.length ? `<div class="total"><span class="sub">총 순수 알코올</span><b>${r1(fs.gOf(d))}g</b></div>${es.map(e => `<div class="fent"><b>${esc(e.name)}</b> <span class="sub">${esc(qtyLabel(e))} · ${e.abv}% · ${r1(e.g)}g</span></div>`).join('')}` : (day.sober ? '<div class="sub">금주했어요</div>' : '')}
          ${(day.cond || []).length ? `<div class="sub">컨디션: ${(day.cond || []).map(k => { const s = GUIDE.SYMPTOMS.find(x => x.k === k); return esc(s ? s.label : k); }).join(', ')}</div>` : ''}
          ${day.memo ? `<div class="fmemo">${esc(day.memo)}</div>` : ''}
          ${(day.photos || []).length ? `<div class="pthumbs">${day.photos.map(id => `<button class="pthumb" data-act="fphotoView" data-v="${owner}|${id}" aria-label="사진 크게 보기"><img data-fphoto="${owner}|${id}" alt="${niceDate(d)} 사진"></button>`).join('')}</div>` : ''}</section>`;
      }).join('');
    }
    const fphotoView = (o, id) => `<h2>친구 사진</h2><img class="photo-big" data-fphoto="${o}|${id}" alt="친구 사진"><div class="row gap8 mt12"><button class="btn ghost sm" data-act="closeSheet">닫기</button></div>`;
    function friends() {
      const fr = S.fr, v = fr.view;
      if (v) {
        const fs = v.store, ym = v.month, [y, mo] = ym.split('-').map(Number), sm = fs ? stats.summarize(fs, monthRange(ym)) : null;
        return `<div class="sc-head"><button class="icon-btn x" data-act="friendBack" aria-label="뒤로">${I.back}</button><span>${esc(v.name)}님의 기록</span></div>
          <div class="cal-head"><h2>${y}년 ${mo}월</h2><button class="icon-btn" data-act="friendMonth" data-v="-1" aria-label="이전 달">${I.prev}</button><button class="icon-btn" data-act="friendMonth" data-v="1" aria-label="다음 달">${I.next}</button></div>
          <div class="note">읽기 전용이에요. 친구가 공유한 기록만 보여요.</div>
          ${v.err ? `<div class="alert"><div class="alert-txt">${esc(v.err)}</div></div>` : !fs ? '<div class="empty">불러오는 중…</div>' : `<div class="stat-chips"><span class="chip-stat">음주 <b>${sm.drink.length}일</b></span><span class="chip-stat tint">금주 <b>${sm.sober.length}일</b></span><span class="chip-stat">순수 알코올 <b>${r1(sm.total)}g</b></span></div>${friendDays(fs, ym)}`}
          <div class="disc">${esc(GUIDE.DISCLAIMER)}</div>`;
      }
      const list = fr.list || [], acc = list.filter(f => f.status === 'accepted'), inc = list.filter(f => f.status === 'pending' && f.direction === 'incoming'), out = list.filter(f => f.status === 'pending' && f.direction === 'outgoing');
      const row = (f, btns, tone) => `<div class="frow"><span class="av ${tone}">${esc(String(f.name || '?').slice(0, 1))}</span><div class="t"><b>${esc(f.name)}</b><small>코드 ${esc(f.code)}</small></div><div class="fbtns">${btns}</div></div>`;
      return `<div class="sc-head"><button class="icon-btn x" data-act="tab" data-v="set" aria-label="뒤로">${I.back}</button><span>친구</span></div>
        <section class="card"><div class="card-h-row"><h3 class="card-h">친구 추가</h3><button class="plus-btn" data-act="shareInvite" aria-label="친구 초대 링크 보내기" title="친구 초대 링크 보내기">＋</button></div><div class="note">친구에게 받은 친구 코드를 입력하세요. 초대 링크로 들어오면 코드가 자동으로 입력돼요. 상대가 수락하면 서로의 기록과 사진이 보여요.</div>
          <div class="row gap8"><input id="fcode" class="grow" placeholder="친구 코드" value="${esc(fr.prefill || '')}" autocapitalize="characters" autocomplete="off"><button class="btn sm" data-act="friendAdd">요청 보내기</button></div></section>
        ${fr.err ? `<div class="alert"><div class="alert-txt">${esc(fr.err)}</div></div>` : ''}
        ${inc.length ? `<section class="card"><h3 class="card-h">받은 요청 <span class="cnt violet">${inc.length}</span></h3>${inc.map(f => row(f, `<button class="btn sm" data-act="friendAccept" data-v="${f.friend_id}">수락</button><button class="btn ghost sm" data-act="friendRemove" data-v="${f.friend_id}">거절</button>`, 'violet')).join('')}</section>` : ''}
        <section class="card"><h3 class="card-h">내 친구 <span class="cnt blue">${acc.length}</span></h3>${acc.length ? acc.map(f => row(f, `<button class="btn soft sm blue" data-act="friendOpen" data-v="${f.friend_id}">기록 보기</button><button class="btn ghost sm" data-act="friendRemove" data-v="${f.friend_id}">끊기</button>`, 'blue')).join('') : `<div class="empty tight">${fr.list ? '아직 친구가 없어요.' : '불러오는 중…'}</div>`}</section>
        ${out.length ? `<section class="card"><h3 class="card-h">보낸 요청 <span class="cnt red">${out.length}</span></h3>${out.map(f => row(f, `<span class="wait">수락 대기 중</span><button class="btn ghost sm" data-act="friendRemove" data-v="${f.friend_id}">취소</button>`, 'red')).join('')}</section>` : ''}`;
    }

    return { scaleSheet, onboard, rangePicker, fphotoView, friends, photoView, nav, cal, rec, amount, amountLive, day, warn, custom, stats: statsView, report, settings };
  }
  DB.createViews = createViews;
})(typeof window !== 'undefined' ? window : globalThis);
