// node tests/telegram.test.cjs
const assert = require('assert');
const bot = require('../api/telegram.js');

const p = t => bot.parseRequest(t);
assert.deepStrictEqual(p('دور لي لوحة ثنائية تحت ١٥ الف'), { q: '', min: null, max: 15000, city: null, car: false, plate: true, count: 2 });
assert.deepStrictEqual(p('لكزس 2015 في الرياض تحت 60,000'), { q: 'لكزس 2015', min: null, max: 60000, city: 'الرياض', car: false, plate: false, count: null });
assert.deepStrictEqual([p('لوحة ثنائية من 10 الى 20 الف').min, p('لوحة ثنائية من 10 الى 20 الف').max, p('لوحة من 10000').min], [10000, 20000, 10000]);
assert.deepStrictEqual(p('شوف لي سيارة لوحة ثلاثة أرقام للبيع'), { q: '', min: null, max: null, city: null, car: true, plate: false, count: 3 });
assert.deepStrictEqual(p('زيادة'), { more: true });
const x = (title, tags, body = '') => ({ title, tags, bodyTEXT: body, price: null });
const car = p('سيارة لوحتها ثلاثية');
assert.ok(bot.matches(x('جيب لكزس 2007', ['حراج السيارات'], 'عليه لوحة مميزة ثلاث ارقام'), car));
assert.ok(!bot.matches(x('لوحة ثلاثية', ['حراج السيارات', 'لوحة مميزه']), car));
assert.ok(bot.matches(x('لوحة ح ب ق 123', ['لوحة مميزه']), p('لوحة ثلاثية')));
assert.strictEqual(bot.price(x('لوحة', [], 'المطلوب 15,000 ورسوم النقل 150 ريال'), []).value, 15000);
assert.strictEqual(bot.price(x('جيب 2009', [], 'السوم 0508651998 وصل 158'), []).som, null);
assert.ok(!bot.matches(x('لوحة أم ASUS ثنائية', ['أجهزة']), p('لوحة ثنائية')));
assert.strictEqual(p('ابي لوحة ثنائية سعرها من 1000 الى 100000 ريال').q, '');
assert.strictEqual(p('وش فيه لوحات ثلاثية السعر من 5 الاف الين 50 الف').q, '');
assert.ok(!bot.matches(x('نشتري لوحات ثنائي', ['لوحة مميزه']), p('لوحة ثنائية')));
const talk = bot.summarize({ authorUsername: 'a' }, [{ body: 'كم؟', authorUsername: 'b' }, { body: ':: الرد محذوف ::', authorUsername: 'c' }, { body: 'تم البيع', authorUsername: 'a' }]);
assert.deepStrictEqual([talk.sold, talk.buyers, talk.count], [true, ['كم؟'], 3]);

const env = { TELEGRAM_BOT_TOKEN: 't', TELEGRAM_SECRET: 's', TELEGRAM_OWNER_ID: '7' };
const ad = (id, title, comments) => ({ id, title, bodyTEXT: '', price: null, commentCount: comments, city: 'الرياض', updateDate: id, URL: `11${id}/x/`, tags: ['حراج السيارات'], imagesList: [] });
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
  assert.ok(hook.sent[0].startsWith('أنا سكرتيرك') && hook.sent[1] === 'هذا بوت خاص.');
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
