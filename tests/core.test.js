// 실행: node --test tests/   (의존성 없음, Node 18+)
const test = require('node:test'), assert = require('node:assert/strict');
const calc = require('../js/core/calc.js');
const { createStore } = require('../js/core/store.js');
const { createDraft } = require('../js/core/draft.js');
const stats = require('../js/core/stats.js');
const { PRODUCTS } = require('../js/data/products.js');
const guide = require('../js/data/guidelines.js');

const memAdapter = () => { let saved = null; return { name: 'mem', async load() { return saved; }, async save(s) { saved = JSON.parse(JSON.stringify(s)); }, get saved() { return saved; } }; };
async function newStore(profile) {
  const adapter = memAdapter();
  const store = createStore({ adapter, products: PRODUCTS, guide });
  await store.load();
  if (profile) store.setProfile(profile);
  return { store, adapter };
}
// 기록 헬퍼: 제품 id, 단위 인덱스, 분량 → 저장
function drink(store, date, pid, unitIdx, qty, abv) {
  const dr = createDraft(store, pid, { date });
  dr.setUnit(unitIdx); dr.preset(qty); if (abv != null) dr.setAbv(abv);
  const r = dr.commit(); assert.ok(r.entry, JSON.stringify(r)); return r.entry;
}

test('순수 알코올 계산 - 요청서의 예시', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} ≠ ${b}`);
  near(calc.gramOf(360, 16), 45.45);   // 소주 한 병
  near(calc.gramOf(180, 16), 22.72);   // 반병
  near(calc.gramOf(120, 16), 15.15);   // 1/3병
  near(calc.gramOf(500, 5), 19.73);    // 맥주 500mL 한 캔
  near(calc.gramOf(180, 16) + calc.gramOf(500, 5), 42.45); // 같은 날 합산
});

test('분량 표기', () => {
  assert.equal(calc.fmtQty(0.5), '½'); assert.equal(calc.fmtQty(1 / 3), '⅓'); assert.equal(calc.fmtQty(0.75), '¾');
  assert.equal(calc.fmtQty(1.5), '1.5'); assert.equal(calc.fmtQty(2), '2'); assert.equal(calc.fmtQty(0.37), '0.37');
  assert.equal(calc.qtyLabel({ t: 'bottle', qty: 0.5 }), '½병');
  assert.equal(calc.qtyLabel({ t: 'can', qty: 1 }), '1캔');
  assert.equal(calc.qtyLabel({ t: 'ml', qty: 180 }), '180mL');
});

test('기록 저장·합산: 참이슬 반병 + 카스 1캔 같은 날', async () => {
  const { store } = await newStore();
  drink(store, '2026-11-26', 'chamisul-fresh', 0, 0.5);       // 360mL 15.7% 반병
  drink(store, '2026-11-26', 'cass', 1, 1);                    // 캔 500mL 4.5%
  const es = store.entriesOf('2026-11-26');
  assert.equal(es.length, 2);
  assert.ok(Math.abs(es[0].g - 180 * 15.7 / 100 * 0.789) < 1e-9);
  assert.ok(Math.abs(store.gOf('2026-11-26') - (es[0].g + es[1].g)) < 1e-9);
  assert.equal(es[0].icon, 'chamisul-fresh'); assert.equal(es[1].icon, 'cass');
  const ag = calc.aggregate(es); assert.equal(ag.length, 2);
});

test('도수 미확인 제품은 입력 전 저장 불가, 입력하면 기본값으로 기억', async () => {
  const { store } = await newStore();
  const dr = createDraft(store, 'daesun', { date: '2026-11-26' });
  assert.equal(dr.validate().field, 'abv');
  assert.equal(dr.commit().error.field, 'abv');
  assert.equal(store.entriesOf('2026-11-26').length, 0);
  dr.setAbv('16.9'); assert.ok(dr.commit().entry);
  assert.equal(store.effAbv(store.getProduct('daesun')), 16.9); // 다음부터 자동
  const dr2 = createDraft(store, 'daesun', { date: '2026-11-27' }); assert.equal(dr2.abv, 16.9);
});

test('수정·삭제와 금주 표시', async () => {
  const { store } = await newStore();
  const d = '2026-11-20';
  const e = drink(store, d, 'chamisul-fresh', 0, 1);
  // 수정: 반병으로
  const dr = createDraft(store, 'chamisul-fresh', { date: d, entry: e }); dr.preset(0.5);
  assert.ok(dr.commit().entry); assert.equal(store.entriesOf(d).length, 1); assert.equal(store.entriesOf(d)[0].qty, 0.5);
  // 삭제
  assert.ok(store.deleteEntry(d, e.id)); assert.equal(store.entriesOf(d).length, 0); assert.equal(store.dayOf(d), undefined);
  // 금주 기록 후 음주 기록하면 금주 해제
  assert.equal(store.toggleSober(d), true); assert.ok(store.isRecorded(d));
  drink(store, d, 'cass', 0, 1, 4.5); assert.equal(store.dayOf(d).sober, false);
});

test('과거 기록은 제품 도수를 바꿔도 유지(스냅샷)', async () => {
  const { store } = await newStore();
  const e = drink(store, '2026-11-01', 'cass', 1, 1);
  const g0 = e.g;
  const p = store.getProduct('cass'); store.saveOverride(p, p.units[1], 9, 500);
  assert.equal(store.entriesOf('2026-11-01')[0].g, g0);
  assert.equal(store.effAbv(p), 9);
});

test('위험도 분석: 하루 기준, 주간 기준, 증상, 임신', async () => {
  const { store } = await newStore(); // 성별 미선택 → 더 낮은 기준(하루 42g 초과)
  drink(store, '2026-11-10', 'chamisul-fresh', 0, 1, 16); // 45.4g
  assert.equal(store.analyze('2026-11-10').level, 'warn');
  drink(store, '2026-11-11', 'chamisul-fresh', 0, 0.5, 16); // 22.7g — 하루/주간 모두 이내
  // 11-11 의 7일 합계: 45.4+22.7=68.1 > 56(주간, 여성/미선택) → 주간 경고
  assert.equal(store.analyze('2026-11-11').level, 'warn');
  assert.ok(store.analyze('2026-11-11').reasons.some(r => /7일/.test(r.text)));
  // 남성 기준: 하루 56g, 주간 112g → 같은 기록이 경고 아님
  store.setProfile({ sex: 'male' });
  assert.equal(store.analyze('2026-11-10').level, 'none');
  assert.equal(store.analyze('2026-11-11').level, 'none');
  // 응급 증상 → 경고 + emergency
  store.toggleSymptom('2026-11-11', 'breath');
  const a = store.analyze('2026-11-11'); assert.equal(a.level, 'warn'); assert.equal(a.emergency, true);
  // 임신 설정 → 음주 기록이 있으면 경고
  store.setProfile({ pregnant: true });
  assert.equal(store.analyze('2026-11-10').level, 'warn');
});

test('연속 음주 3일 이상은 앱 자체 규칙으로 안내', async () => {
  const { store } = await newStore({ sex: 'male' });
  ['2026-11-01', '2026-11-02', '2026-11-03'].forEach(d => drink(store, d, 'cass', 0, 0.25, 4.5));
  assert.equal(store.streak('2026-11-03'), 3);
  const a = store.analyze('2026-11-03'); assert.equal(a.level, 'warn');
  assert.ok(a.reasons.some(r => /연속/.test(r.text) && /앱 자체 규칙/.test(r.basis)));
  assert.equal(store.analyze('2026-11-02').level, 'none');
});

test('통계: 기록 없는 날은 첫 기록일 이후부터 자동 금주로 세고, 이전 기간과 비교', async () => {
  const { store } = await newStore({ sex: 'male' });
  drink(store, '2026-11-02', 'chamisul-fresh', 0, 0.5, 16);
  drink(store, '2026-11-03', 'cass', 1, 1, 5);
  store.toggleSober('2026-11-05');
  const r = stats.periodRange('month', 0, '2026-11-27'), s = stats.summarize(store, r, '2026-11-27');
  assert.equal(r.label, '2026년 11월');
  assert.equal(s.drink.length, 2); assert.equal(s.sober.length, 23);           // 첫 기록일(11-02) 이후 오늘(11-27) 이전의 기록 없는 날 11-04~11-26 = 23일(11-05 는 직접 기록)
  assert.ok(Math.abs(s.total - (calc.gramOf(180, 16) + calc.gramOf(500, 5))) < 1e-9);
  assert.equal(s.maxDrink, 2); assert.equal(s.maxSober, 23);
  assert.deepEqual(Object.keys(s.byCat).sort(), ['beer', 'soju']);
  const prev = stats.summarize(store, stats.periodRange('month', -1, '2026-11-27'), '2026-11-27');
  assert.equal(prev.total, 0); assert.equal(stats.changePct(s.total, prev.total), null);
  assert.equal(prev.sober.length, 0);                              // 첫 기록일(11-02) 이전인 10월은 금주로 세지 않음
  assert.ok(s.abvAvg > 5 && s.abvAvg < 16);                         // 평균 도수(양 가중): 소주 180mL 16% + 맥주 500mL 5%
  const w = stats.periodRange('week', 0, '2026-11-27'); assert.equal(w.from, '2026-11-22'); assert.equal(w.to, '2026-11-28');
  assert.equal(stats.periodRange('year', 0, '2026-11-27').to, '2026-12-31');
  assert.equal(stats.weeklySeries(store, 12, '2026-11-27').length, 12);
});

test('직접 추가 제품·즐겨찾기·최근 기록', async () => {
  const { store } = await newStore();
  const id = store.addCustom({ name: '내 수제맥주', cat: 'beer', abv: 6, unit: 'can', ml: 355 });
  const p = store.getProduct(id); assert.equal(p.name, '내 수제맥주'); assert.match(store.imageId(p, 'can'), /^custom~can~\d+~내 수제맥$/); assert.equal(p.cat, 'beer'); assert.equal(p.sub, '내가 추가'); // 고른 종류에 들어가고, 임시 그림은 이름·색으로 자동 생성
  drink(store, '2026-11-04', id, 0, 1);
  assert.ok(Math.abs(store.entriesOf('2026-11-04')[0].g - calc.gramOf(355, 6)) < 1e-9);
  assert.equal(store.recent[0], id);
  store.toggleFav('cass'); assert.deepEqual(store.fav, ['cass']); store.toggleFav('cass'); assert.deepEqual(store.fav, []);
  store.deleteCustom(id); assert.equal(store.getProduct(id), undefined);
});

test('mL 직접 입력', async () => {
  const { store } = await newStore();
  const dr = createDraft(store, 'chamisul-fresh', { date: '2026-11-06' });
  dr.setUnit('ml'); dr.customQty(150);
  const n = dr.numbers(); assert.equal(n.totalMl, 150); assert.ok(Math.abs(n.g - calc.gramOf(150, 15.7)) < 1e-9); assert.equal(n.fill, 150 / 360);
  assert.ok(dr.commit().entry);
  const e = store.entriesOf('2026-11-06')[0]; assert.equal(e.t, 'ml'); assert.equal(calc.qtyLabel(e), '150mL');
});

test('저장·불러오기·가져오기·초기화', async () => {
  const { store, adapter } = await newStore();
  drink(store, '2026-11-08', 'cass', 0, 1, 4.5); await store.flush();
  assert.equal(Object.keys(adapter.saved.days).length, 1);
  const json = store.exportJSON();
  store.wipe(); assert.equal(store.entriesOf('2026-11-08').length, 0);
  store.importData(JSON.parse(json)); assert.equal(store.entriesOf('2026-11-08').length, 1);
  assert.throws(() => store.importData({ nope: 1 }));
  // 새 스토어가 저장된 데이터를 읽는다
  await store.flush();
  const s2 = createStore({ adapter, products: PRODUCTS, guide }); await s2.load();
  assert.equal(s2.entriesOf('2026-11-08').length, 1);
});

test('제품 DB: 도수·용량 미확인 값은 비어 있고, 모든 제품에 이미지 id 가 있다', () => {
  const ids = new Set(PRODUCTS.map(p => p.id)); assert.equal(ids.size, PRODUCTS.length, '제품 id 중복');
  PRODUCTS.forEach(p => { assert.ok(p.units.length, p.id); if (p.st === 'none') assert.ok(p.abv == null || p.note, p.id + ' 미확인 제품에 값이 있음'); });
  const orig = PRODUCTS.find(p => p.id === 'chamisul-original'); assert.equal(orig.abv, 20.1); assert.equal(orig.st, 'ref'); // 사용자가 알려 준 값(빨간 뚜껑 20.1도)
  const bok = PRODUCTS.find(p => p.id === 'bokbunja'); assert.equal(bok.abv, null); assert.ok(bok.note); // 제품마다 달라 비워 둠
});

test('캘린더 날짜 상태(dayStatus)·연속 금주·최근 7일 비교', async () => {
  const { store } = await newStore({ sex: 'male' });
  drink(store, '2026-11-20', 'cass', 1, 1, 4.5);                 // 기준 이내
  drink(store, '2026-11-21', 'jack-daniels', 0, 1, 40);          // 700mL 40% = 220g → 경고
  store.toggleSober('2026-11-23'); store.toggleSober('2026-11-24'); store.toggleSober('2026-11-25');
  assert.equal(store.dayStatus('2026-11-20'), 'ok');
  assert.equal(store.dayStatus('2026-11-21'), 'warn');
  assert.equal(store.dayStatus('2026-11-23'), 'sober');
  const T26 = '2026-11-26';
  assert.equal(store.dayStatus('2026-11-22', T26), 'sober');       // 기록 없는 날은 자동 금주
  assert.equal(store.isAutoSober('2026-11-22', T26), true); assert.equal(store.isAutoSober('2026-11-23', T26), false); // 23일은 직접 기록
  assert.equal(store.dayStatus(T26, T26), 'none');                 // 오늘은 하루가 끝나야 자동 금주
  assert.equal(store.dayStatus('2026-11-19', T26), 'none');        // 첫 기록일(11-20) 이전은 집계 안 함
  assert.equal(store.dayStatus('2026-11-27', T26), 'none');        // 미래
  assert.equal(stats.soberStreak(store, '2026-11-25'), 4);         // 22(자동)+23·24·25(직접)
  assert.equal(stats.soberStreak(store, T26), 4);                  // 오늘 미기록이면 어제부터
  assert.equal(stats.soberStreak(store, '2026-11-22'), 0);         // 21일에 마심
  const w = stats.weekCompare(store, '2026-11-26');
  assert.equal(w.sober, 4); assert.ok(Math.abs(w.cur - (calc.gramOf(500, 4.5) + calc.gramOf(700, 40))) < 1e-9);
  assert.equal(w.prev, 0); assert.equal(w.pct, null);
});

test('경고 누적 횟수에 따라 단계와 권장 행동이 달라진다', () => {
  const guide = require('../js/data/guidelines.js');
  const t1 = guide.advise({ monthWarn: 1, yearWarn: 1, monthDrink: 3 });
  const t2 = guide.advise({ monthWarn: 3, yearWarn: 5, monthDrink: 8 });
  const t3a = guide.advise({ monthWarn: 4, yearWarn: 6, monthDrink: 12 });
  const t3b = guide.advise({ monthWarn: 1, yearWarn: 12, monthDrink: 2 });
  assert.deepEqual([t1.tier, t2.tier, t3a.tier, t3b.tier], [1, 2, 3, 3]);
  assert.ok(/3번째/.test(t2.headline) && /4회/.test(t3a.headline) && /올해 경고 12회/.test(t3b.headline));
  assert.ok(t1.actions.length < t3a.actions.length && t1.actions.join() !== t2.actions.join());
  assert.ok(t3a.actions.some(x => /AUDIT-K/.test(x)));
  assert.equal(guide.RISKS.length, 4);
  guide.RISKS.forEach(r => r.papers.forEach(k => assert.ok(guide.PAPERS[k] && /^https:\/\//.test(guide.PAPERS[k].url), k)));
});

test('사진: 기록에 id 로 붙이고(개수 제한 없음) 지우면 빈 날은 정리된다', async () => {
  const { store: s } = await newStore();
  for (let i = 0; i < 12; i++) s.addPhoto('2026-11-10', 'p' + i);
  s.addPhoto('2026-11-10', 'p0'); // 같은 id 중복 방지
  assert.equal(s.photosOf('2026-11-10').length, 12);
  assert.equal(s.isRecorded('2026-11-10'), false); // 사진만 있는 날은 기록/금주로 세지 않음
  for (let i = 0; i < 12; i++) s.removePhoto('2026-11-10', 'p' + i);
  assert.equal(s.dayOf('2026-11-10'), undefined);
  s.toggleSober('2026-11-11'); s.addPhoto('2026-11-11', 'x'); s.toggleSober('2026-11-11');
  assert.deepEqual(s.photosOf('2026-11-11'), ['x']); // 사진이 있으면 금주 취소해도 날이 남음
});

test('주간 목표 진행·금주 배지', async () => {
  const { store: s } = await newStore();
  assert.deepEqual(stats.goalProgress(s, '2026-11-25'), []);              // 목표 없으면 비어 있음
  s.setGoals({ weekDays: '2', weekG: 100 });
  assert.deepEqual(s.goals, { weekDays: 2, weekG: 100 });
  s.setGoals({ weekDays: -3 }); assert.equal(s.goals.weekDays, null);     // 음수는 목표 없음
  s.setGoals({ weekDays: 99 }); assert.equal(s.goals.weekDays, 7);       // 주 7일 상한
  s.setGoals({ weekDays: 2 });
  // 2026-11-25(수) 기준 이번 주: 11-22(일)~11-28. 11-23, 11-24에 각 소주 반병(약 22g), 11-27은 미래라 집계 제외
  drink(s, '2026-11-23', 'chamisul-fresh', 0, 0.5); drink(s, '2026-11-24', 'chamisul-fresh', 0, 0.5); drink(s, '2026-11-27', 'chamisul-fresh', 0, 0.5);
  const p = stats.goalProgress(s, '2026-11-25'), d = p.find(x => x.key === 'days'), g = p.find(x => x.key === 'g');
  assert.equal(d.cur, 2); assert.equal(d.met, true); assert.equal(d.over, false); assert.equal(d.pct, 100);
  assert.ok(g.cur > 40 && g.cur < 48 && g.pct < 50 && !g.over, JSON.stringify(g));
  drink(s, '2026-11-25', 'chamisul-fresh', 0, 0.5);
  assert.equal(stats.goalProgress(s, '2026-11-25').find(x => x.key === 'days').over, true);
  // 배지: 11-10~11-16 직접 금주 기록 + 이어서 17~22일은 기록이 없어 자동 금주 → 최장 13일(3·7일 배지)
  for (let i = 10; i <= 16; i++) s.toggleSober('2026-11-' + i);
  const b = stats.badges(s, '2026-11-25');
  assert.equal(stats.longestSober(s, '2026-11-25'), 13); assert.deepEqual(b.earned, [3, 7]); assert.equal(b.cur, 0); assert.equal(b.next, 3);
});

test('카스 라이트·테라 라이트: 병·캔 단위, 참고값 표시, 이미지 id 연결', () => {
  for (const [id, bottleMl] of [['cass-light', 330], ['terra-light', 500]]) {
    const p = PRODUCTS.find(x => x.id === id); assert.ok(p, id + ' 없음');
    assert.equal(p.cat, 'beer'); assert.equal(p.abv, 4); assert.equal(p.st, 'ref'); assert.ok(p.src && p.note);
    assert.ok(p.units.some(u => u.t === 'can') && p.units.some(u => u.t === 'bottle' && u.ml === bottleMl), id + ' 단위');
  }
  const ids = require('../js/ui/icons-svg.js').ICON_IDS;
  for (const id of ['cass-light', 'cass-light-bottle', 'cass-light-glass', 'terra-light', 'terra-light-bottle', 'terra-light-glass']) assert.ok(ids.includes(id), id + ' 그림');
});

test('분량 선택: 버튼은 ½·1·2, +/− 는 1씩(분수는 직접 입력에서만)', async () => {
  const { store } = await newStore();
  assert.deepEqual(calc.FRACS, [0.5, 1, 2]);
  const dr = createDraft(store, 'chamisul-fresh', { date: '2026-11-20' });
  assert.equal(dr.qty, 1);
  dr.step(1); assert.equal(dr.qty, 2); dr.step(1); assert.equal(dr.qty, 3); assert.equal(dr.customMode, false); // 3병도 일반 상태
  dr.step(-1); assert.equal(dr.qty, 2); dr.step(-1); assert.equal(dr.qty, 1); dr.step(-1); assert.equal(dr.qty, 1); // 1 아래로는 내려가지 않음
  dr.preset(0.5); dr.step(1); assert.equal(dr.qty, 1); // ½ 에서 + 는 1
  dr.customQty(1.5); assert.equal(dr.customMode, true); dr.step(1); assert.equal(dr.qty, 2); dr.customQty(2.5); dr.step(-1); assert.equal(dr.qty, 2); // 소수는 정수로 정리
  dr.customQty(0.25); assert.equal(dr.qty, 0.25); // 직접 입력은 분수도 가능
  assert.equal(calc.isPreset(0.5) && calc.isPreset(1) && calc.isPreset(3), true); assert.equal(calc.isPreset(0.75) || calc.isPreset(1.5), false);
});

test('통계 한 줄 코멘트: 빈도·양·도수에 따라 칭찬/주의가 바뀜', () => {
  const g = require('../js/data/guidelines.js'), th = g.thresholds({ sex: 'male' });
  const base = { now: true, kind: 'month', label: '2026년 11월', elapsedDays: 28, drinkDays: 0, soberDays: 0, total: 0, warnDays: 0, abvAvg: null, th };
  assert.equal(g.periodComment(base).tone, 'none');
  const sober = g.periodComment(Object.assign({}, base, { soberDays: 28 })); assert.equal(sober.tone, 'good'); assert.ok(/28일/.test(sober.text));
  const light = g.periodComment(Object.assign({}, base, { drinkDays: 3, soberDays: 25, total: 60, abvAvg: 5 })); assert.equal(light.tone, 'good');
  const ok = g.periodComment(Object.assign({}, base, { drinkDays: 9, soberDays: 19, total: 150, abvAvg: 6 })); assert.equal(ok.tone, 'ok');
  const warn = g.periodComment(Object.assign({}, base, { drinkDays: 6, soberDays: 22, total: 300, warnDays: 2, abvAvg: 5 })); assert.equal(warn.tone, 'warn'); assert.ok(/도수는 낮아도/.test(warn.text));
  const alert = g.periodComment(Object.assign({}, base, { drinkDays: 16, soberDays: 12, total: 900, warnDays: 6, abvAvg: 16.5 })); assert.equal(alert.tone, 'alert'); assert.ok(/센 술/.test(alert.text)); // 높은 도수 언급
  assert.equal(g.periodComment(base).text, g.periodComment(base).text);                         // 같은 기간엔 같은 문구
  const texts = new Set(['2026년 8월', '2026년 9월', '2026년 10월', '2026년 11월'].map(l => g.periodComment(Object.assign({}, base, { label: l, soberDays: 28 })).text)); assert.ok(texts.size >= 2); // 기간이 바뀌면 문구가 바뀜
  assert.ok(!/진단|안전합니다|치료/.test([sober, light, ok, warn, alert].map(x => x.text).join(' ')));      // 의학적 단정 표현 없음
});

test('자동 금주: 첫 기록 전·오늘·미래는 세지 않고, 마신 날로 바꾸면 금주가 풀림', async () => {
  const { store } = await newStore();
  assert.equal(store.firstRecordDate(), null); assert.equal(store.isSober('2026-11-10', '2026-11-20'), false); // 기록이 하나도 없으면 아무 날도 금주로 세지 않음
  drink(store, '2026-11-10', 'cass', 1, 1, 4.5);
  assert.equal(store.firstRecordDate(), '2026-11-10');
  assert.equal(store.isSober('2026-11-09', '2026-11-20'), false); assert.equal(store.isSober('2026-11-12', '2026-11-20'), true);
  assert.equal(store.isSober('2026-11-20', '2026-11-20'), false); assert.equal(store.isSober('2026-11-21', '2026-11-20'), false);
  drink(store, '2026-11-12', 'cass', 1, 1, 4.5); assert.equal(store.isSober('2026-11-12', '2026-11-20'), false);  // 기록하면 금주가 아님
  const s = stats.summarize(store, stats.periodRange('month', 0, '2026-11-20'), '2026-11-20'); assert.equal(s.sober.length, 8); // 11일 + 13~19일
});

test('친구 초대 링크: 만들기와 읽기', () => {
  assert.equal(calc.inviteUrl('https://a.github.io/drink-diary/', 'ab12cd34'), 'https://a.github.io/drink-diary/?friend=AB12CD34');
  assert.equal(calc.inviteUrl('https://a.github.io/x/?old=1#h', 'ZZ99'), 'https://a.github.io/x/?friend=ZZ99');   // 기존 쿼리·해시 제거
  assert.equal(calc.inviteUrl('https://a.github.io/x/', null), 'https://a.github.io/x/');                          // 코드가 없으면 앱 주소만
  assert.equal(calc.inviteCode('?friend=ab12cd34'), 'AB12CD34'); assert.equal(calc.inviteCode('?x=1&friend=CODE0001&y=2'), 'CODE0001');
  assert.equal(calc.inviteCode('?friend=<script>'), null); assert.equal(calc.inviteCode('?friend=ab'), null); assert.equal(calc.inviteCode(''), null); // 이상한 값은 무시
});

test('나이 계산·생일 판정', () => {
  assert.equal(calc.ageFrom('1995', '', '', '2026-11-29'), '31');                // 해만 고르면 해 차이
  assert.equal(calc.ageFrom('1995', '12', '1', '2026-11-29'), '30');             // 올해 생일 전이면 한 살 적음
  assert.equal(calc.ageFrom('1995', '11', '29', '2026-11-29'), '31');            // 생일 당일
  assert.equal(calc.ageFrom('', '3', '4', '2026-11-29'), ''); assert.equal(calc.ageFrom('2099', '', '', '2026-11-29'), ''); // 비었거나 미래는 ''
  assert.equal(calc.isBirthday('2026-03-14', 3, 14), true); assert.equal(calc.isBirthday('2025-03-14', '3', '14'), true); // 해와 상관없이 매년
  assert.equal(calc.isBirthday('2026-03-15', 3, 14), false); assert.equal(calc.isBirthday('2026-03-14', '', ''), false);
  assert.equal(calc.isBirthday('2027-02-28', 2, 29), true); assert.equal(calc.isBirthday('2028-02-28', 2, 29), false); assert.equal(calc.isBirthday('2028-02-29', 2, 29), true); // 2/29생은 평년에 2/28
});

test('도수·용량은 한 번 입력하면 영구 저장(항상), 다시 입력하면 새 값으로 바뀜', async () => {
  const { store, adapter } = await newStore();
  const bok = store.getProduct('bokbunja'), unit = bok.units[0];                       // 도수·용량이 비어 있는 제품
  assert.equal(store.effAbv(bok), null); assert.equal(store.effMl(bok, unit), null);
  const dr = createDraft(store, 'bokbunja', { date: '2026-11-10' }); dr.saveDef = false;   // 체크박스가 꺼져 있어도 저장되어야 함
  dr.setAbv(15); dr.setUnitMl(375); dr.preset(1); assert.ok(dr.commit().entry);
  assert.equal(store.effAbv(bok), 15); assert.equal(store.effMl(bok, unit), 375);
  const dr2 = createDraft(store, 'bokbunja', { date: '2026-11-11' }); assert.equal(dr2.abv, 15); assert.equal(dr2.unitMl, 375); // 다음에 들어오면 그대로 보임
  await store.flush();                                                                    // 저장소에 쓴 뒤 새로 불러와도 유지
  const again = createStore({ adapter, products: PRODUCTS, guide }); await again.load();
  assert.equal(again.effAbv(again.getProduct('bokbunja')), 15); assert.equal(again.effMl(again.getProduct('bokbunja'), unit), 375);
  // 기본값이 있는 제품: 바꿨다가 원래 값으로 되돌리면 옛 저장값이 남지 않아야 함
  const cass = store.getProduct('cass'), cu = cass.units[1];                              // 캔 500mL, 도수 4.5
  let d3 = createDraft(store, 'cass', { date: '2026-11-12' }); d3.setUnit(1); d3.setAbv(6); d3.setUnitMl(480); d3.commit();
  assert.equal(store.effAbv(cass), 6); assert.equal(store.effMl(cass, cu), 480);
  d3 = createDraft(store, 'cass', { date: '2026-11-13' }); d3.setUnit(1); d3.setAbv(4.5); d3.setUnitMl(500); d3.commit();
  assert.equal(store.effAbv(cass), 4.5); assert.equal(store.effMl(cass, cu), 500);
  assert.equal(store.raw().overrides.cass, undefined);                                    // 빈 저장값은 정리됨
});

test('직접 추가한 술: 고른 종류에 들어가고 저장·재접속 후에도 남음, 디자인은 임시 생성', async () => {
  const { store, adapter } = await newStore();
  const id = store.addCustom({ name: '내 막걸리', cat: 'makgeolli', abv: 6, unit: 'bottle', ml: 750 }); await store.flush();
  const again = createStore({ adapter, products: PRODUCTS, guide }); await again.load();
  const p = again.getProduct(id); assert.ok(p && p.custom && p.cat === 'makgeolli' && p.abv === 6 && p.units[0].ml === 750);
  assert.ok(again.allProducts().filter(x => x.custom).some(x => x.id === id));
  const icon = require('../js/ui/icons-svg.js'), key = again.imageId(p, 'bottle');
  const svg = icon.drinkIcon(key, 1, { h: 60 }); assert.ok(/^<svg/.test(svg) && svg.includes('내 막걸리'), '임시 그림에 이름 글자');
  assert.notEqual(icon.drinkIcon('custom~can~10~가나', 1, {}), icon.drinkIcon('custom~can~200~가나', 1, {}));   // 이름(색)이 다르면 다른 그림
  assert.ok(!icon.drinkIcon('custom~bottle~10~<b>', 1, {}).includes('<b>'));                                 // 이상한 글자는 그림에 들어가지 않음(기본 그림으로 대체)
});
