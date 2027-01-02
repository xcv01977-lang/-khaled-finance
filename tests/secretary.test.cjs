// node tests/secretary.test.cjs
const assert = require('assert');
const S = require('../api/_secretary.js');
const now = Date.parse('2027-01-02T08:00:00Z'); // 11 ص بالرياض
const at = t => new Date(S.parseReminder(t, now).at + 3 * 3600e3).toISOString().slice(0, 16);
assert.strictEqual(at('ذكرني بعد ٣٠ دقيقة أطلع'), '2027-01-02T11:30');
assert.strictEqual(at('ذكرني بكرة 9 ص أتصل'), '2027-01-03T09:00');
assert.strictEqual(at('ذكرني الساعة 5 أطلع'), '2027-01-02T17:00');
assert.strictEqual(S.parseReminder('ذكرني بكرة 9 ص أتصل على المعقب', now).text, 'أتصل على المعقب');
assert.strictEqual(S.parseReminder('ذكرني بالموعد', now), null);

const db = {}, env = { TELEGRAM_BOT_TOKEN: 't' }, out = [];
const redis = async cmds => cmds.map(c => {
  if (c[0] === 'GET') return { result: db[c[1]] || null };
  if (c.includes('NX') && db[c[1]]) return { result: null };
  db[c[1]] = c[2]; return { result: 'OK' };
});
const ctx = { env, redis, chat: 7, send: async t => out.push(t), fetcher: async () => ({ ok: true, text: async () => '<item><title>خبر &amp; مهم</title><link>https://n/1</link></item>' }) };
(async () => {
  for (const t of ['احفظ سيارتي لكزس', 'وش تعرف عني', 'مهمة أجدد', 'مهامي', 'تم 1', 'ذكرني بعد 1 دقيقة اشرب', 'أخبار الرياضة']) assert.ok(await S.handle(t, ctx), t);
  assert.ok(out[1].includes('سيارتي لكزس') && out[3].includes('أجدد') && out[4].includes('شطبت'));
  assert.ok(out[6].includes('خبر & مهم'));
  assert.strictEqual(await S.handle('لوحة ثنائية', ctx), false);
  const got = [], sendTo = async (c, t) => got.push(t), later = Date.parse('2027-01-02T15:30:00Z') + 400 * 864e5; // 6:30 م
  assert.strictEqual(await S.tick({ sendTo, env, redis, owner: 7, now: later }), 2);
  assert.strictEqual(await S.tick({ sendTo, env, redis, owner: 7, now: later }), 0);
  assert.ok(got[0].includes('أذكار المساء') && got[1].includes('اشرب'));
  console.log('secretary: ok');
})().catch(e => { console.error(e); process.exit(1); });
