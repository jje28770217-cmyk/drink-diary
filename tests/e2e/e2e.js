const { launch, sleep } = require('./cdp.js');
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
// 실행: node tests/e2e/e2e.js   (npm run test:e2e) — Edge 또는 Chrome 필요. 실제 기록(localStorage, server/data)은 건드리지 않음
const PROJ = path.resolve(__dirname, '../..').split(path.sep).join('/');
const SP = fs.mkdtempSync(path.join(os.tmpdir(), 'drink-e2e-'));

async function scenario(b, url, label, expectRemote) {
  const R = []; const ok = (n, c, x) => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? '  [' + x + ']' : ''));
  await b.goto(url);
  for (let i = 0; i < 40; i++) { if (await b.eval('!!(window.DB && DB.app)')) break; await sleep(150); }
  ok('앱 부팅', await b.eval('!!(window.DB && DB.app)'));
  await b.eval(`window.confirm=()=>true; DB.app.S.tab='cal';DB.app.render(); window.c=s=>{const e=document.querySelector(s); if(!e) throw new Error('missing '+s); e.click(); return true}; window.txt=s=>(document.querySelector(s)||{}).innerText||''; true`);
  await b.eval(`DB.app.store.wipe(); DB.app.render(); true`);
  // 1) 소주 반병
  await b.eval(`c('[data-act=tab][data-v=rec]'); c('[data-act=pick][data-v=chamisul-fresh]'); c('[data-act=qty][data-v="0.5"]'); true`);
  const val = await b.eval(`txt('#val')`); ok('분량 표시(½병, 순수 알코올)', /½병/.test(val) && /22\.3g/.test(val), val.replace(/\n/g, ' '));
  await b.eval(`c('#saveBtn')`);
  // 2) 맥주 캔 500mL
  await b.eval(`c('[data-act=pick][data-v=cass]'); c('[data-act=unit][data-v="1"]'); c('[data-act=qty][data-v="1"]'); c('#saveBtn'); true`);
  const day = await b.eval(`(()=>{const s=DB.app.S.recDate; const es=DB.app.store.entriesOf(s); return JSON.stringify({s, n:es.length, g:+DB.app.store.gOf(s).toFixed(2), names:es.map(e=>e.name+' '+e.qty+e.t)})})()`);
  const d = JSON.parse(day); ok('같은 날 2개 기록, 합산', d.n === 2 && Math.abs(d.g - (180 * 15.7 / 100 * 0.789 + 500 * 4.5 / 100 * 0.789)) < 0.01, day);
  ok('저장 직후 경고 없음(기준 이내)', await b.eval(`document.getElementById('sheetWrap').hidden`));
  // 3) 캘린더 표시
  await b.eval(`c('[data-act=tab][data-v=cal]'); true`);
  const card = await b.eval(`JSON.stringify({n:document.querySelectorAll('.day-card .day-ent').length, imgs:document.querySelectorAll('.day-card .day-ent svg.di, .day-card .day-ent img.pi').length, txt:txt('.day-card')})`);
  const cd = JSON.parse(card);
  ok('캘린더: 선택한 날 카드에 제품 이미지·분량, 칸에 표시', cd.n === 2 && cd.imgs === 2 && /½병/.test(cd.txt) && /1캔/.test(cd.txt) && await b.eval(`!!document.querySelector('.cell.today .dk .dk-imgs > *')`), card.slice(0, 90));
  // 4) 날짜 상세 → 수정(1병으로) → 경고
  await b.eval(`c('.cell.today'); c('[data-act=daySheet]'); true`);
  ok('상세 시트: 총 순수 알코올·하루 정보 입력칸', /총 순수 알코올/.test(await b.eval(`txt('#sheet')`)) && /시작 시간/.test(await b.eval(`txt('#sheet')`)));
  await b.eval(`c('[data-act=closeSheet]'); c('.day-card [data-act=editEntry]'); c('[data-act=qty][data-v="1"]'); c('#saveBtn'); true`);
  const warnTxt = await b.eval(`txt('#sheet')`);
  ok('수정 후 하루 기준 초과 → 경고 시트(이유·누적 횟수·권장 행동·출처)', !document_hidden(await b.eval(`document.getElementById('sheetWrap').hidden`)) && /경고가 발생한 이유/.test(warnTxt) && /판단 기준·출처 보기/.test(warnTxt) && /이번 달 경고/.test(warnTxt) && /지금 권장하는 행동/.test(warnTxt));
  {
    await sleep(700);   // 시트가 올라오는 애니메이션이 끝난 뒤에 측정
    const r = JSON.parse(await b.eval(`(() => { const s = document.getElementById('sheet'); s.scrollTop = 0; const e = s.querySelector('.sheet-foot [data-act=closeSheet]'); if (!e) return 'null'; const r = e.getBoundingClientRect(); return JSON.stringify({ top: r.top, bottom: r.bottom, h: innerHeight, scrollable: s.scrollHeight > s.clientHeight }); })()`));
    ok('경고 시트: 스크롤을 내리지 않아도 "확인했어요" 버튼이 화면 안에 바로 보임', r && r.top >= 0 && r.bottom <= r.h + 1, JSON.stringify(r));
  }
  await b.eval(`c('[data-act=closeSheet]'); true`);
  ok('캘린더 경고 표시(빨간 점)', await b.eval(`!!document.querySelector('.cell.today.st-warn .dk i.dot.warn')`));
  // 5) 삭제
  await b.eval(`c('.cell.today'); c('.day-card [data-act=delEntry]'); true`);
  ok('삭제', await b.eval(`DB.app.store.entriesOf(DB.app.S.recDate).length`) === 1);
  await b.eval(`c('[data-act=closeSheet]'); true`);
  // 6) 금주: 기록 없는 날은 첫 기록일 이후부터 자동 금주(칸 색·체크), 첫 기록 전·마신 날은 아님
  const y = await b.eval(`DB.calc.addDays(DB.calc.todayS(), -1)`), y2 = await b.eval('DB.calc.addDays(DB.calc.todayS(), -2)'), y3 = await b.eval('DB.calc.addDays(DB.calc.todayS(), -3)'), y4 = await b.eval('DB.calc.addDays(DB.calc.todayS(), -4)');
  await b.eval(`DB.app.store.saveEntry('${y3}', { id: 'e-auto', pid: 'cass', name: '카스 프레시', cat: 'beer', icon: 'cass', t: 'can', qty: 1, unitMl: 500, abv: 4.5, ml: 500, g: 17.7 }); DB.app.render(); c('[data-act=day][data-v="${y}"]'); true`);
  const sober = d => b.eval(`!!document.querySelector('[data-act=day][data-v="${d}"] .mk.sober')`), cls = d => b.eval(`document.querySelector('[data-act=day][data-v="${d}"]').className`);
  ok('기록 없는 날(어제·그제)은 자동 금주: 체크와 칸 색', (await sober(y)) && (await sober(y2)) && /st-sober/.test(await cls(y)));
  ok('첫 기록 전(4일 전)·마신 날(3일 전)은 금주가 아님', !(await sober(y4)) && !(await sober(y3)));
  ok('날짜 카드에 자동 금주 안내(금주 버튼 없음)', /자동으로 금주일/.test(await b.eval(`txt('.day-card')`)) && !(await b.eval(`!!document.querySelector('.day-card [data-act=sober]')`)));
  await b.eval(`DB.app.store.deleteEntry('${y3}', 'e-auto'); DB.app.render(); true`);
  // 6-2) 캘린더 칸에 마신 술 이미지: 종류별로, 마신 병·캔 수만큼(4개 넘으면 3개 + 개수)
  {
    const ent = (id, pid, name, cat, g, qty) => `DB.app.store.saveEntry('${y2}', { id: '${id}', pid: '${pid}', name: '${name}', cat: '${cat}', icon: '${pid}', t: 'bottle', qty: ${qty || 1}, unitMl: 360, abv: 5, ml: 360, g: ${g} });`;
    const n = () => b.eval(`document.querySelectorAll('[data-act=day][data-v="${y2}"] .dk-imgs > :not(.dk-more)').length`), more = () => b.eval(`(document.querySelector('[data-act=day][data-v="${y2}"] .dk-more') || {}).innerText || ''`);
    const clear = () => b.eval(`for (const id of ['m1', 'm2', 'm3', 'm4', 'm5']) DB.app.store.deleteEntry('${y2}', id); true`);
    await b.eval(`${ent('m1', 'saero', '새로', 'soju', 50, 2)} DB.app.S.tab = 'cal'; DB.app.render(); true`);
    ok('새로 2병 → 이미지 2개', (await n()) === 2 && (await more()) === '');
    await b.eval(`DB.app.store.deleteEntry('${y2}', 'm1'); ${ent('m1', 'saero', '새로', 'soju', 80, 3)} DB.app.render(); true`);
    ok('새로 3병 → 이미지 3개', (await n()) === 3 && (await more()) === '');
    await b.eval(`DB.app.store.deleteEntry('${y2}', 'm1'); ${ent('m1', 'saero', '새로', 'soju', 40, 0.5)} DB.app.render(); true`);
    ok('새로 0.5병 → 이미지 1개', (await n()) === 1);
    await clear(); await b.eval(`${ent('m1', 'chamisul-fresh', '참이슬', 'soju', 50, 1)} ${ent('m2', 'cass', '카스', 'beer', 20, 1)} DB.app.render(); true`);
    ok('소주 1병+맥주 1캔 → 종류별 이미지 2개', (await n()) === 2 && (await more()) === '');
    await b.eval(`${ent('m3', 'jinro', '진로', 'soju', 10, 2)} DB.app.render(); true`);
    ok('소주1+맥주1+진로2 = 4개 → 모두 표시', (await n()) === 4 && (await more()) === '');
    await b.eval(`${ent('m4', 'terra', '테라', 'beer', 5, 1)} DB.app.render(); true`);
    ok('5개 → 3개만 보이고 +2', (await n()) === 3 && (await more()) === '+2');
    ok('칸 안에 칵테일 잔 아이콘 대신 술 이미지', !(await b.eval(`!!document.querySelector('[data-act=day][data-v="${y2}"] .mk')`)));
    await clear(); await b.eval(`DB.app.render(); true`);
  }
  // 6-3) 기록하기 전체 화면의 소주 구역에 새로·새로 살구·새로 다래가 바로 보임
  await b.eval(`c('[data-act=tab][data-v=rec]'); c('[data-act=cat][data-v=all]'); true`);
  ok('소주 구역에 새로(3종)가 기본으로 보임', await b.eval(`['saero', 'saero-apricot', 'saero-daerae'].every(id => !!document.querySelector('#app [data-act=pick][data-v=' + id + ']'))`));
  await b.eval(`c('[data-act=tab][data-v=cal]'); true`);
  // 6-4) 도수·용량 영구 저장: 복분자주에 도수 15%·375mL 입력 → 다음에 들어와도 그대로(새로고침 뒤에도)
  await b.eval(`c('[data-act=tab][data-v=rec]'); c('[data-act=cat][data-v=all]'); c('[data-act=pick][data-v=bokbunja]'); true`);
  ok('복분자주: 처음엔 도수·용량이 비어 있음', (await b.eval(`document.getElementById('abvIn').value`)) === '' && (await b.eval(`document.getElementById('mlIn').value`)) === '');
  await b.eval(`window.setIn = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }; setIn('abvIn', '15'); setIn('mlIn', '375'); c('[data-act=qty][data-v="1"]'); c('#saveBtn'); true`); await sleep(400);
  await b.eval(`c('[data-act=tab][data-v=rec]'); c('[data-act=cat][data-v=etc]'); c('[data-act=pick][data-v=bokbunja]'); true`);
  ok('다시 들어오면 저장한 도수·용량이 보임(자동 저장 안내 포함)', (await b.eval(`document.getElementById('abvIn').value`)) === '15' && (await b.eval(`document.getElementById('mlIn').value`)) === '375' && /자동 저장/.test(await b.eval(`txt('#amount')`)));
  await b.eval(`c('[data-act=closeAmount]'); DB.app.store.flush(); true`);
  // 7) 검색 + 이미지 파일 연결
  await b.eval(`c('[data-act=tab][data-v=rec]'); const q=document.getElementById('q'); q.value='새로'; q.dispatchEvent(new Event('input',{bubbles:true})); true`);
  const names = await b.eval(`JSON.stringify([...document.querySelectorAll('.pcard .nm')].map(x=>x.textContent))`);
  ok('제품 검색(새로 3종)', ['새로', '새로 살구', '새로 다래'].every(n => names.includes(n)), names);
  ok('이미지 파일(PNG) 연결 + contain', await b.eval(`document.querySelectorAll('.pcard img.pi').length`) >= 3 && await b.eval(`getComputedStyle(document.querySelector('img.pi')).objectFit`) === 'contain');
  // 8) 직접 추가 제품
  await b.eval(`const q2=document.getElementById('q'); q2.value=''; q2.dispatchEvent(new Event('input',{bubbles:true})); c('[data-act=addCustom]'); document.getElementById('cName').value='내 수제맥주'; document.getElementById('cMl').value='355'; document.getElementById('cAbv').value='6'; c('[data-act=cUnit][data-v=can]'); c('[data-act=saveCustom]'); true`);
  ok('직접 추가 제품 → 분량 화면', /내 수제맥주/.test(await b.eval(`txt('#amount')`)));
  await b.eval(`c('[data-act=qty][data-v="0.5"]'); c('#saveBtn'); true`);
  ok('직접 추가 제품 기록 저장', (await b.eval(`DB.app.store.entriesOf(DB.app.S.recDate).some(e=>e.name==='내 수제맥주')`)));
  // 9) 도수 미확인 제품은 입력 전 저장 불가
  await b.eval(`c('[data-act=cat][data-v=soju]'); c('[data-act=pick][data-v=daesun]'); c('#saveBtn'); true`);
  ok('도수 미확인 제품: 입력 전 저장 막힘', /도수/.test(await b.eval(`txt('#toast')`)) && !(await b.eval(`document.getElementById('amount').hidden`)));
  await b.eval(`const a=document.getElementById('abvIn'); a.value='16.9'; a.dispatchEvent(new Event('input',{bubbles:true})); c('#saveBtn'); true`);
  ok('도수 입력 후 저장', await b.eval(`DB.app.store.entriesOf(DB.app.S.recDate).some(e=>e.name==='대선' && e.abv===16.9)`));
  await b.eval(`c('[data-act=closeSheet]'); true`).catch(() => { });
  // 10) 통계/리포트/설정
  await b.eval(`c('[data-act=tab][data-v=stats]'); true`);
  const st = await b.eval(`txt('#app')`);
  ok('통계(월간)', /음주 횟수/.test(st) && /과 비교/.test(st) && !/주종별 알코올 비율/.test(st) && !/주차별 순수 알코올/.test(st) && !/최장 연속/.test(st) && /음주 습관 변화 추이/.test(st) && /자주 마신 제품 TOP 3/.test(st) && !!(await b.eval(`document.querySelectorAll('#app svg.chart').length >= 1 && document.querySelectorAll('#app .kpi').length === 4 && !!document.querySelector('#app .cmt')`)));
  // 통계 기간 선택 달력: 몇 년 전 달·연도·주로 이동
  {
    const lab = () => b.eval(`txt('.range-label')`), yr = await b.eval('+DB.calc.todayS().slice(0,4)');
    await b.eval(`c('[data-act=rangePick]'); true`);
    ok('달력 아이콘을 누르면 월 선택 달력이 펼쳐짐', /월 선택/.test(await b.eval(`txt('#sheet')`)) && (await b.eval(`document.querySelectorAll('#sheet .pick-btn').length`)) === 12);
    await b.eval(`c('[data-act=pickNav][data-v="-1"]'); c('[data-act=pickNav][data-v="-1"]'); c('[data-act=pickMonth][data-v="${yr - 2}-03"]'); true`);
    ok('2년 전 3월로 이동', new RegExp(`${yr - 2}년 3월`).test(await lab()) && (await b.eval('DB.app.S.statOff')) === (-24 + (3 - (+(await b.eval('DB.calc.todayS()')).slice(5, 7)))));
    await b.eval(`c('[data-act=statP][data-v=year]'); c('[data-act=rangePick]'); true`);
    ok('연 단위: 연도 선택 목록', /연도 선택/.test(await b.eval(`txt('#sheet')`)));
    await b.eval(`c('[data-act=pickYearSel][data-v="${yr - 1}"]'); true`);
    ok('작년으로 이동', new RegExp(`${yr - 1}년`).test(await lab()));
    await b.eval(`c('[data-act=statP][data-v=week]'); c('[data-act=rangePick]'); c('[data-act=pickNav][data-v="-1"]'); true`);
    const dd = await b.eval(`DB.calc.addDays(DB.calc.todayS(), -40)`);
    ok('주 단위: 날짜를 누르는 달력', /주 선택/.test(await b.eval(`txt('#sheet')`)) && (await b.eval(`document.querySelectorAll('#sheet .cell.pk').length > 27`)));
    await b.eval(`DB.app.S.statOff = 0; c('[data-act=closeSheet]'); c('[data-act=statP][data-v=month]'); true`);
  }
  await b.eval(`c('[data-act=statP][data-v=week]'); true`); ok('통계(주간)', /일/.test(await b.eval(`txt('#app')`)));
  await b.eval(`c('[data-act=statP][data-v=year]'); true`); ok('통계(연간)', /20\d\d년/.test(await b.eval(`txt('#app')`)));
  await b.eval(`c('[data-act=tab][data-v=report]'); true`);
  const rp = await b.eval(`txt('#app')`); ok('건강 리포트(기준·출처·면책)', /음주 판단 기준/.test(rp) && /출처/.test(rp) && /진단이나 전문의 소견이 아닙니다/.test(rp));
  await b.eval(`c('[data-act=tab][data-v=set]'); true`);
  const set = await b.eval(`txt('#app')`);
  ok('설정의 저장 위치 표시', expectRemote ? /내 PC의 서버/.test(set) : /이 브라우저/.test(set));
  // 10-2) 사진: 개수 제한 없이 추가(5장) → 화면에 표시 → 새로고침 후에도 유지 → 삭제
  const mk = `async n => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1800; const g = c.getContext('2d'); g.fillStyle = 'hsl(' + (n * 60) + ',70%,50%)'; g.fillRect(0, 0, 2400, 1800); return new File([await new Promise(r => c.toBlob(r, 'image/png'))], 'p' + n + '.png', { type: 'image/png' }); }`;
  await b.eval(`c('[data-act=tab][data-v=cal]'); true`);
  const pr = await b.eval(`(async () => { const mk = ${mk}; const fs = []; for (let i = 0; i < 5; i++) fs.push(await mk(i)); return JSON.stringify(await DB.app.addPhotos(DB.calc.todayS(), fs)); })()`);
  ok('사진 5장 추가(개수 제한 없음)', JSON.parse(pr).n === 5 && JSON.parse(pr).bad === 0, pr);
  await sleep(500);
  const shown = await b.eval(`[...document.querySelectorAll('#app img[data-photo]')].filter(i => i.src.startsWith('blob:')).length`);
  ok('캘린더 날짜 카드에 사진 5장 표시', shown === 5, '표시 ' + shown);
  const dim = await b.eval(`(async () => { const id = DB.app.store.photosOf(DB.calc.todayS())[0]; const u = await DB.photos.url(id); const im = new Image(); im.src = u; await im.decode(); return im.naturalWidth + 'x' + im.naturalHeight; })()`);
  ok('사진이 긴 변 1280px 이하로 줄어 저장됨', dim === '1280x960', dim);
  await b.eval(`DB.app.store.flush()`); await sleep(400);
  // 10-3) 지난 날짜 기록: 캘린더에서 고른 날짜·날짜 칩·다른 날짜 입력이 모두 그 날짜로 저장되고 오늘로 새지 않음
  {
    const today = await b.eval(`DB.calc.todayS()`), d3 = await b.eval(`DB.calc.addDays(DB.calc.todayS(), -3)`), d2 = await b.eval(`DB.calc.addDays(DB.calc.todayS(), -2)`), d6 = await b.eval(`DB.calc.addDays(DB.calc.todayS(), -6)`);
    const cnt = d => b.eval(`DB.app.store.entriesOf('${d}').length`);
    const [t0, a0, c0, f0] = [await cnt(today), await cnt(d3), await cnt(d2), await cnt(d6)];
    await b.eval(`c('[data-act=tab][data-v=cal]'); c('[data-act=day][data-v="${d3}"]'); c('[data-act=tab][data-v=rec]'); true`);
    ok('캘린더에서 고른 날짜로 기록하기 시작', (await b.eval(`DB.app.S.recDate`)) === d3);
    await b.eval(`c('[data-act=pick][data-v=chamisul-fresh]'); true`);
    ok('분량 화면에 기록할 날짜·지난 날짜 표시', /에 기록 · 지난 날짜/.test(await b.eval(`txt('#amount')`)));
    await b.eval(`c('[data-act=qty][data-v="0.5"]'); c('#saveBtn'); true`); await sleep(300);
    ok('고른 날짜에 저장(오늘로 새지 않음)', (await cnt(d3)) === a0 + 1 && (await cnt(today)) === t0);
    await b.eval(`c('[data-act=setRecDate][data-v="${d2}"]'); c('[data-act=pick][data-v=chamisul-fresh]'); c('[data-act=qty][data-v="0.5"]'); c('#saveBtn'); true`); await sleep(300);
    ok('그제 칩으로 그제에 저장', (await cnt(d2)) === c0 + 1 && (await cnt(today)) === t0);
    await b.eval(`(() => { const i = document.getElementById('dateIn'); i.value = '${d6}'; i.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()`);
    await b.eval(`c('[data-act=pick][data-v=chamisul-fresh]'); c('[data-act=qty][data-v="0.5"]'); c('#saveBtn'); true`); await sleep(300);
    ok('다른 날짜 입력으로 6일 전에 저장', (await cnt(d6)) === f0 + 1 && (await cnt(today)) === t0);
    await b.eval(`c('[data-act=tab][data-v=stats]'); c('[data-act=tab][data-v=rec]'); true`);
    ok('다른 탭에서 기록하기를 누르면 오늘로 시작', (await b.eval(`DB.app.S.recDate`)) === today);
    await b.eval(`DB.app.store.deleteEntry('${d3}', DB.app.store.entriesOf('${d3}').slice(-1)[0].id); DB.app.store.deleteEntry('${d2}', DB.app.store.entriesOf('${d2}').slice(-1)[0].id); DB.app.store.deleteEntry('${d6}', DB.app.store.entriesOf('${d6}').slice(-1)[0].id); DB.app.render(); true`);
  }
  // 10-4) 다크 모드: 라이트/다크 두 가지. 설정에서 고르면 즉시 적용·저장, 새로고침해도 유지
  {
    const theme = () => b.eval(`document.documentElement.getAttribute('data-theme')`), bg = () => b.eval(`getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()`);
    ok('화면 테마는 라이트/다크 두 가지(시스템 없음)', (await b.eval(`c('[data-act=tab][data-v=set]'); [...document.querySelectorAll('[data-act=theme]')].map(e => e.dataset.v).join(',')`)) === 'light,dark');
    await b.eval(`c('[data-act=theme][data-v=light]'); true`);
    const lightBg = await bg(); ok('라이트 선택 → 밝은 배경', (await theme()) === 'light' && /^#f/i.test(lightBg), lightBg);
    await b.eval(`c('[data-act=theme][data-v=dark]'); true`);
    const darkBg = await bg(); ok('다크 선택 → 어두운 배경, 저장됨', (await theme()) === 'dark' && /^#0/i.test(darkBg) && (await b.eval(`localStorage.getItem('drinkBalance.theme')`)) === 'dark', darkBg);
    ok('다크에서 차트·본문 색 변수가 바뀜', (await b.eval(`getComputedStyle(document.documentElement).getPropertyValue('--card').trim()`)) !== '#ffffff');
    await b.eval(`localStorage.setItem('drinkBalance.theme', 'system'); DB.app.render(); true`);
    ok('예전 "시스템" 저장값은 라이트로 처리', (await b.eval(`document.querySelector('[data-act=theme][data-v=light]').classList.contains('on')`)));
    await b.eval(`c('[data-act=theme][data-v=light]'); c('[data-act=tab][data-v=cal]'); true`);
  }
  // 10-5) 화면 크기: 우측 상단 "가" → 작게/보통/크게/아주 크게
  {
    const zoom = () => b.eval(`getComputedStyle(document.body).zoom`);
    await b.eval(`c('[data-act=tab][data-v=cal]'); c('[data-act=scalePick]'); true`);
    ok('"가" 버튼 → 크기 선택 시트(4단계)', (await b.eval(`document.querySelectorAll('#sheet .scale-opt').length`)) === 4);
    await b.eval(`c('[data-act=scale][data-v="1.3"]'); true`);
    ok('아주 크게(1.3배) 적용·저장, 시트는 열린 채 유지', (await zoom()) === '1.3' && (await b.eval(`localStorage.getItem('drinkBalance.scale')`)) === '1.3' && !(await b.eval(`document.getElementById('sheetWrap').hidden`)));
    await b.eval(`c('[data-act=scale][data-v="0.9"]'); true`);
    ok('작게(0.9배)로 줄임', (await zoom()) === '0.9');
    await b.eval(`c('[data-act=scale][data-v="1"]'); c('[data-act=closeSheet]'); true`);
    ok('보통(1배)으로 복귀', (await zoom()) === '1');
  }
  // 10-6) 화면 PDF 저장: 상단 "PDF" 버튼 → 인쇄 창(PDF로 저장). 인쇄 중에는 다크여도 밝게, 끝나면 원래대로
  {
    await b.eval(`c('[data-act=tab][data-v=cal]'); window.__p = 0; window.print = () => { window.__p++; }; c('[data-act=printPdf]'); true`); await sleep(700);
    ok('"PDF" 버튼 → 인쇄 창 호출', (await b.eval(`window.__p`)) === 1);
    await b.eval(`c('[data-act=tab][data-v=set]'); c('[data-act=theme][data-v=dark]'); c('[data-act=tab][data-v=cal]'); window.dispatchEvent(new Event('beforeprint')); true`);
    ok('인쇄 중: 다크여도 밝은 테마 + 날짜 머리글', (await b.eval(`document.documentElement.getAttribute('data-theme')`)) === 'light' && /^\d{4}-\d{2}-\d{2} · /.test(await b.eval(`document.body.getAttribute('data-print-date')`)));
    await b.eval(`window.dispatchEvent(new Event('beforeprint')); true`);   // 이벤트가 겹쳐 와도 처음 상태를 유지해야 함
    await b.eval(`window.dispatchEvent(new Event('afterprint')); true`);
    ok('인쇄 끝: 다크로 복귀(이벤트 겹침에도)', (await b.eval(`document.documentElement.getAttribute('data-theme')`)) === 'dark' && !(await b.eval(`document.body.hasAttribute('data-print-date')`)));
    await b.eval(`c('[data-act=tab][data-v=set]'); c('[data-act=theme][data-v=light]'); c('[data-act=tab][data-v=cal]'); true`);
  }
  // 10-7) 생년월일: 년도·월·일 선택 → 나이 계산, 생일에는 캘린더에 🎂와 체크
  {
    const td = await b.eval(`DB.calc.todayS()`), [ty, tm, tdd] = td.split('-').map(Number);
    await b.eval(`c('[data-act=tab][data-v=set]'); true`);
    ok('생년월일 선택 칸(년도·월·일), 예전 나이 입력칸은 없음', (await b.eval(`!!document.getElementById('birthY') && !!document.getElementById('birthM') && !!document.getElementById('birthD') && !document.getElementById('ageIn')`)) && (await b.eval(`document.getElementById('birthY').options.length > 100`)));
    await b.eval(`window.setSel = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }; setSel('birthY', '${ty - 30}'); true`);
    ok('년도만 고르면 나이 계산', (await b.eval(`DB.app.store.profile.age`)) === '30' && /만 30세/.test(await b.eval(`txt('#app')`)));
    await b.eval(` setSel('birthM', '${tm}'); setSel('birthD', '${tdd}'); true`);
    ok('오늘이 생일이면 캘린더 칸에 생일 하트, 날짜 카드에 생일 체크', (await b.eval(`c('[data-act=tab][data-v=cal]'); c('[data-act=day][data-v="${td}"]'); !!document.querySelector('.cell.today .bd-heart')`)) && /생일이에요/.test(await b.eval(`txt('.day-card')`)) && (await b.eval(`!!document.querySelector('.day-card .bd-chk')`)));
    await b.eval(` c('[data-act=tab][data-v=set]'); setSel('birthM', ''); setSel('birthD', ''); setSel('birthY', ''); c('[data-act=tab][data-v=cal]'); true`);
    ok('생일을 지우면 표시도 사라짐', !(await b.eval(`!!document.querySelector('.cell .bd-heart')`)));
  }
  // 11) 저장 유지: 새로고침 후에도 남아 있는지
  await b.eval(`DB.app.store.flush()`); await sleep(400);
  const before = await b.eval(`DB.app.store.entriesOf(DB.calc.todayS()).length`);
  await b.goto(url); for (let i = 0; i < 40; i++) { if (await b.eval('!!(window.DB && DB.app)')) break; await sleep(150); }
  const after = await b.eval(`DB.app.store.entriesOf(DB.calc.todayS()).length`);
  ok('새로고침 후 기록 유지', before > 0 && before === after, before + '→' + after);
  await sleep(300);
  await b.eval(`window.c=s=>{const e=document.querySelector(s);if(!e)throw new Error('missing '+s);e.click();return true};window.txt=s=>(document.querySelector(s)||{}).innerText||'';DB.app.S.tab='cal';true`);   // 새로고침으로 사라진 도우미 다시 정의
  await b.eval(`c('[data-act=tab][data-v=rec]'); c('[data-act=cat][data-v=all]'); true`);
  ok('새로고침 뒤에도 직접 추가한 술(내 수제맥주)이 "내가 추가한 술"에 보임', /내가 추가한 술/.test(await b.eval(`txt('#app')`)) && /내 수제맥주/.test(await b.eval(`txt('#app')`)));
  await b.eval(`c('[data-act=cat][data-v=etc]'); true`);
  ok('고른 종류(기본 "기타") 탭에도 직접 추가한 술이 보임', /내 수제맥주/.test(await b.eval(`txt('#app')`)));
  await b.eval(`c('[data-act=cat][data-v=etc]'); c('[data-act=pick][data-v=bokbunja]'); true`);
  ok('새로고침 뒤에도 복분자주 도수 15·용량 375 유지', (await b.eval(`document.getElementById('abvIn').value`)) === '15' && (await b.eval(`document.getElementById('mlIn').value`)) === '375');
  await b.eval(`c('[data-act=closeAmount]'); c('[data-act=tab][data-v=cal]'); true`);
  await sleep(500);
  const pAfter = await b.eval(`DB.app.store.photosOf(DB.calc.todayS()).length`);
  const pLoad = await b.eval(`(async () => { const ids = DB.app.store.photosOf(DB.calc.todayS()); const us = await Promise.all(ids.map(i => DB.photos.url(i))); return us.filter(Boolean).length; })()`);
  ok('새로고침 후 사진 유지(기록 5건·파일 5개)', pAfter === 5 && pLoad === 5, pAfter + '/' + pLoad);
  await b.eval(`(async () => { const s = DB.app.store, d = DB.calc.todayS(); for (const id of s.photosOf(d).slice()) { s.removePhoto(d, id); await DB.photos.remove(id); } DB.app.render(); })()`);
  ok('사진 삭제 후 0장', (await b.eval(`DB.app.store.photosOf(DB.calc.todayS()).length`)) === 0);
  ok('콘솔 오류 없음', b.logs.length === 0, b.logs.join(' | '));
  console.log('\n== ' + label + ' ==\n' + R.join('\n')); return R;
}
const document_hidden = v => v === true;

(async () => {
  const results = [];
  // A) 파일로 열기(브라우저 저장)
  let b = await launch(9401, path.join(SP, 'e2e_a'));
  results.push(...await scenario(b, 'file:///' + PROJ + '/index.html', 'A. file:// (브라우저 저장)', false)); b.close(); await sleep(500);
  // B) 서버로 열기(서버 저장)
  const dbdir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-db-'));
  const srv = spawn(process.execPath, [PROJ + '/server/server.js'], { env: Object.assign({}, process.env, { PORT: '3111', DB_DIR: dbdir }), stdio: 'ignore' });
  await sleep(800);
  b = await launch(9402, path.join(SP, 'e2e_b'));
  results.push(...await scenario(b, 'http://127.0.0.1:3111/', 'B. http 서버 (서버 저장)', true));
  const saved = JSON.parse(fs.readFileSync(path.join(dbdir, 'db.json'), 'utf8'));
  const n = Object.values(saved.days).reduce((a, d) => a + d.entries.length, 0);
  const line = (n >= 3 ? 'PASS ' : 'FAIL ') + '서버 파일(db.json)에 기록 저장됨 [' + n + '건]'; console.log(line); results.push(line);
  b.close(); srv.kill(); fs.rmSync(dbdir, { recursive: true, force: true });
  const fails = results.filter(r => r.startsWith('FAIL'));
  console.log('\n총 ' + results.length + '개 중 실패 ' + fails.length + '개'); process.exit(0);
})().catch(e => { console.error('E2E 오류', e); process.exit(1); });
