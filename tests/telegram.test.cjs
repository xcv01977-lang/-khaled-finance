// node tests/telegram.test.cjs
const assert = require('assert');
const bot = require('../api/telegram.js');

assert.deepStrictEqual(bot.parseRequest('دور لي لوحة ثنائية تحت ١٥ الف'), { q: 'لوحة ثنائية', max: 15000, city: null });
assert.deepStrictEqual(bot.parseRequest('لكزس 2015 في الرياض تحت 60,000'), { q: 'لكزس 2015', max: 60000, city: 'الرياض' });

const env = { TELEGRAM_BOT_TOKEN: 't', TELEGRAM_SECRET: 's', TELEGRAM_OWNER_ID: '7' };
const ad = (id, title, comments) => ({ id, title, bodyTEXT: '', price: null, commentCount: comments, city: 'الرياض', updateDate: id, URL: `11${id}/x/` });
async function run(from, secret = 's') {
  const sent = [];
  const fetch = async (url, o) => {
    const b = JSON.parse(o.body);
    if (url.includes('telegram')) { sent.push(b.text); return { ok: true }; }
    const items = b.query.includes('comments') ? [{ body: 'السوم 12 الف' }] : [ad(1, 'لكزس 2015', 1), ad(2, 'لكزس 2015 تم البيع', 0)];
    return { ok: true, json: async () => ({ data: { r: { items } } }) };
  };
  const res = { setHeader() {}, end() {} };
  await bot({ method: 'POST', headers: { 'x-telegram-bot-api-secret-token': secret }, body: { message: { text: 'لكزس 2015', from: { id: from }, chat: { id: from, type: 'private' } } } }, res, { env, fetch });
  return { code: res.statusCode, sent };
}

(async () => {
  const ok = await run(7);
  assert.ok(ok.sent[0].includes('السوم 12,000') && ok.sent[0].includes('/11' + '1/x/') && !ok.sent[0].includes('تم البيع'));
  assert.deepStrictEqual((await run(8)).sent, ['هذا بوت خاص.']);
  assert.deepStrictEqual(await run(7, 'x'), { code: 401, sent: [] });
  // متغير واحد: الربط يولد كلمة السر، وأول مرسل يصير صاحب البوت
  let hook, owner;
  const one = { TELEGRAM_BOT_TOKEN: 't', KV_REST_API_URL: 'https://kv', KV_REST_API_TOKEN: 'k', VERCEL_PROJECT_PRODUCTION_URL: 'x.app' };
  const fetch = async (url, o) => {
    const b = JSON.parse(o.body);
    if (url.includes('setWebhook')) { hook = b; return { ok: true, json: async () => ({ ok: true }) }; }
    if (url.startsWith('https://kv')) { if (String(b[0][1]).startsWith('mali:tg:owner')) owner = owner || b[0][2]; return { ok: true, json: async () => [{}, { result: owner }] }; }
    hook.sent.push(b.text); return { ok: true };
  };
  const res = { setHeader() {}, end() {} };
  await bot({ method: 'GET', url: '/api/telegram?setup', headers: {} }, res, { env: one, fetch });
  assert.strictEqual(hook.url, 'https://x.app/api/telegram');
  hook.sent = [];
  const say = from => bot({ method: 'POST', headers: { 'x-telegram-bot-api-secret-token': hook.secret_token }, body: { message: { text: '/start', from: { id: from }, chat: { id: from, type: 'private' } } } }, res, { env: one, fetch });
  await say(7); await say(8);
  assert.ok(hook.sent[0].startsWith('أرسل لي') && hook.sent[1] === 'هذا بوت خاص.');
  // التخزين خربان: لازم يرد ولا يسكت
  hook.sent = [];
  await bot({ method: 'POST', headers: { 'x-telegram-bot-api-secret-token': hook.secret_token }, body: { message: { text: 'هلا', from: { id: 7 }, chat: { id: 7, type: 'private' } } } }, res,
    { env: one, fetch: async (url, o) => url.startsWith('https://kv') ? { ok: false, status: 401 } : fetch(url, o) });
  assert.ok(hook.sent[0].startsWith('رقمك: 7'));
  // صفحة الفحص تطلع كل الأسطر
  let page;
  await bot({ method: 'GET', url: '/api/telegram?status', headers: {} }, { setHeader() {}, end(t) { page = t; } },
    { env: one, fetch: async url => ({ ok: true, json: async () => url.includes('haraj') ? { data: { r: { items: [1] } } } : url.startsWith('https://kv') ? [{ result: null }] : { result: { username: 'x_bot' } } }) });
  assert.ok(page.includes('@x_bot') && page.includes('حراج: تمام (1)') && page.includes('آخر رسالة: لا يوجد'));
  console.log('telegram: ok');
})().catch(e => { console.error(e); process.exit(1); });
