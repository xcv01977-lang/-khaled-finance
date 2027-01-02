// خادم الويدجت + كود Scriptable (بواجهة Scriptable مقلّدة) + أرقام الملخص
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../mali9-core.js');
const api = require('../api/widget.js');
let passed = 0;
const t = async (name, fn) => { await fn(); passed++; };

const store = new Map();
const redis = async cmds => cmds.map(([c, k, v]) => {
  if (c === 'SET') { store.set(k, v); return { result: 'OK' }; }
  if (c === 'GET') return { result: store.get(k) || null };
  store.delete(k); return { result: 1 };
});
const call = async (method, key, body) => {
  const res = { setHeader() {}, end(t) { this.body = JSON.parse(t); } };
  await api({ method, headers: { 'x-mali-key': key }, body }, res, { redis, creds: { url: 'x', token: 'y' } });
  return res;
};
const KEY = 'w'.repeat(32);

function sample() {
  const s = C.emptyState();
  s.income = [{ id: 'i-salary', name: 'الراتب', amount: 10000, confirmed: true, bank: '', startCycle: '2026-10' }];
  s.fixed = [
    { id: 'f-house', name: 'البيت', amount: 1000, bank: '', flexible: false, wallet: true, startCycle: '2026-10', endCycle: '' },
    { id: 'f-net', name: 'النت', amount: 300, bank: '', flexible: false, dueDay: 7, startCycle: '2026-10', endCycle: '' }
  ];
  s.entries = [{ id: 'a', kind: 'fixed', ref: 'f-house', amount: 400, date: '2026-10-30', note: '' }];
  return s;
}

// تشغيل scriptable.js بواجهة مقلدة تجمع النصوص
async function run(json, family, param = '', today = '2026-11-06') {
  const texts = [];
  const any = () => new Proxy(function () {}, { get: (o, k) => k === 'then' ? undefined : k in o ? o[k] : (o[k] = any()), apply: () => any(), construct: () => any() });
  const node = () => new Proxy({ addText(x) { texts.push(String(x)); return any(); }, addStack: () => node(), addImage: () => ({}), presentLarge: async () => {} },
    { get: (o, k) => k === 'then' ? undefined : k in o ? o[k] : () => {}, set: () => true });
  let widget = null;
  const files = new Map();
  const Color = function () {}; Color.white = () => ({});
  const env = {
    Color, Size: function () {}, Point: function () {}, Rect: function () {}, Path: any(), DrawContext: any(), Image: any(), Data: any(), LinearGradient: function () {}, Font: { boldSystemFont() {}, systemFont() {} },
    ListWidget: function () { return node(); },
    FileManager: { local: () => ({ joinPath: (a, b) => a + '/' + b, documentsDirectory: () => '', writeString: (p, v) => files.set(p, v), readString: p => files.get(p), fileExists: p => files.has(p), remove: p => files.delete(p) }) },
    Request: function () { this.loadJSON = async () => json; },
    config: { widgetFamily: family, runsInWidget: true }, args: { widgetParameter: param },
    Script: { setWidget: w => { widget = w; }, complete() {} },
    Date: class extends Date { constructor(...a) { super(...(a.length ? a : [today + 'T09:00:00'])); } static now() { return new Date(today + 'T09:00:00').getTime(); } }
  };
  const code = fs.readFileSync(path.join(__dirname, '..', 'scriptable.js'), 'utf8');
  const AsyncFn = (async () => {}).constructor;
  await new AsyncFn(...Object.keys(env), code)(...Object.values(env));
  assert.ok(widget, 'الويدجت ما انبنى');
  return texts.join(' | ');
}

(async () => {
  const data = C.widgetSummary(sample(), new Date('2026-11-06T09:00:00'));
  await t('الملخص: المحفظة والجاي والمسموح', async () => {
    assert.strictEqual(data.wallets[0].left, 600);
    assert.deepStrictEqual([data.dues[0].name, data.dues[0].due], ['النت', '2026-11-07']);
    assert.strictEqual(data.allow.left, Math.floor(data.cash / data.daysLeft));
  });
  await t('الخادم: يحفظ المعروف بس، ويقرأ ويمسح، ويرفض مفتاح قصير', async () => {
    assert.strictEqual((await call('GET', 'short')).statusCode, 401);
    assert.strictEqual((await call('POST', KEY, { data: Object.assign({ secret: 'x' }, data) })).statusCode, 200);
    const got = await call('GET', KEY);
    assert.strictEqual(got.body.data.cash, data.cash);
    assert.ok(!('secret' in got.body.data) && ![...store.keys()].some(k => k.includes(KEY)));
    await call('DELETE', KEY);
    assert.strictEqual((await call('GET', KEY)).statusCode, 404);
  });
  await t('الأهم أولاً: دفعة بكرة، وبعد الموعد متأخرة، والنسخة الفاضية تنعرف', async () => {
    assert.deepStrictEqual([data.tip.big, data.tip.level, data.week.length, data.empty], ['بكرة', 'warn', 7, false]);
    assert.strictEqual(C.widgetSummary(sample(), new Date('2026-11-08T09:00:00')).tip.big, 'مستحقة');   // مهلة يومين مثل التطبيق
    assert.strictEqual(C.widgetSummary(sample(), new Date('2026-11-10T09:00:00')).tip.big, 'متأخرة');
    assert.strictEqual(C.widgetSummary(C.emptyState(), new Date('2026-11-06T09:00:00')).empty, true);
  });
  await t('محفظة متجاوزة ويومية مخلصة: ما فيه مبلغ سالب ولا مسموح وهمي', async () => {
    const s = sample();
    s.entries[0].amount = 1200;
    s.settings.pinnedBudget = 'f-house';
    s.fixed[0].flexible = true;
    const d = C.widgetSummary(s, new Date('2026-11-06T09:00:00'));
    assert.strictEqual(d.tip.big, 'خلصت');
    assert.strictEqual(d.allow.left, 0);
    assert.ok((await run({ ok: true, data: d }, 'small', '1', '2026-11-07')).includes('يومية البيت | 0'));
  });
  await t('اليوم التالي: التنبيه ما يختفي، وشاشة القفل تبين العمر', async () => {
    const s = sample(); s.entries[0].amount = 1200;
    const d = C.widgetSummary(s, new Date('2026-11-03T09:00:00'));
    assert.ok((await run({ ok: true, data: d }, 'small', '', '2026-11-04')).includes('خلصت'));
    const e = C.widgetSummary(sample(), new Date('2026-11-05T09:00:00'));
    assert.ok((await run({ ok: true, data: e }, 'small', '', '2026-11-07')).includes('النت اليوم'));
    for (const f of ['accessoryInline', 'accessoryCircular']) assert.ok((await run({ ok: true, data: e }, f, '', '2026-11-07')).includes('قبل 2 يوم'), f);
  });
  const j = { ok: true, data };
  await t('كل المقاسات تعرض أرقام', async () => {
    assert.ok((await run(j, 'small')).includes('النت بكرة'));
    assert.ok((await run(j, 'medium')).includes('باقي على الراتب'));
    assert.ok((await run(j, 'medium', 'مربعات')).includes('البيت'));
    assert.ok((await run(j, 'small', '1')).includes('مسموح اليوم'));
    assert.ok((await run(j, 'small', '2')).includes('البيت  600'));
    for (const a of [['small'], ['small', '1'], ['small', '2'], ['medium'], ['medium', 'دفعات'], ['large'], ['accessoryInline'], ['accessoryRectangular']]) assert.ok(!(await run(j, ...a)).includes('معك'), a.join(' '));
    assert.ok((await run(j, 'small', '3')).includes('النت | بكرة'));
    assert.ok((await run(j, 'medium', 'محافظ')).includes('البيت'));
    assert.ok((await run(j, 'medium', 'دفعات')).includes('بكرة | النت'));
    assert.ok((await run(j, 'large')).includes('محدث 09:00'));
    for (const f of ['accessoryInline', 'accessoryCircular', 'accessoryRectangular']) assert.ok((await run(j, f)).length, f);
  });
  await t('بعد يوم: «متأخرة»، وبعد الراتب: يطلب فتح التطبيق، وبدون بيانات: رسالة', async () => {
    assert.ok((await run(j, 'large', '', '2026-11-10')).includes('متأخرة | النت'));
    assert.ok((await run(j, 'large', '', data.salaryDay)).includes('افتح مالي من أيقونته'));
    assert.ok((await run({ ok: false, error: 'none' }, 'small')).includes('ما وصلت أرقام'));
  });
  console.log(passed + ' اختبار ناجح');
})().catch(e => { console.error(e); process.exit(1); });
