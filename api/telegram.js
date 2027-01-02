// بوت تيليجرام لحراج: ترسل له طلبك ويرد بالإعلانات وأسعارها وسومها.
// يكفي متغير واحد في Vercel: TELEGRAM_BOT_TOKEN، ثم افتح /api/telegram?setup مرة وحدة.
// أول من يراسل البوت يصير صاحبه (ينحفظ في Upstash). TELEGRAM_OWNER_ID يغني عن التخزين.
const crypto = require('crypto');
const secretary = require('./_secretary.js');
const HARAJ = 'https://graphql.haraj.com.sa/';
const FIELDS = 'id title bodyTEXT price{formattedPrice} commentCount city updateDate URL tags imagesList authorUsername';
const SEARCH = `query($q:String!,$p:Int){r:search(search:$q,page:$p){items{${FIELDS}}}}`;
const TAG = `query($q:String!,$p:Int){r:posts(tag:$q,page:$p,limit:30){items{${FIELDS}}}}`;
const COMMENTS = 'query($id:Int!,$p:Int){r:comments(postId:$id,page:$p){items{body authorUsername} pageInfo{hasNextPage}}}';
const CITIES = ['الرياض', 'جده', 'جدة', 'مكه', 'مكة', 'المدينه', 'المدينة', 'الشرقيه', 'الشرقية', 'الدمام', 'القصيم', 'أبها', 'الطايف', 'الطائف', 'تبوك', 'حائل', 'جيزان', 'نجران', 'الباحة', 'الجوف', 'ينبع'];
const BATCH = 6;
const COUNT = { 1: /احادي|رقم واحد/, 2: /ثنايي|ثنائي|رقمين/, 3: /ثلاثي|ثلاث[هة]? ?ارقام|ثلاث[هة] ?ارقام|3 ?ارقام/, 4: /رباعي|اربع[هة]? ?ارقام|4 ?ارقام/ };
const COUNT_WORDS = /(^|\s)(?:احادي[هة]?|ثنا[ئي]ي?[هة]?|ثلاثي[هة]?|رباعي[هة]?|رقمين|(?:رقم واحد)|(?:ثلاث[هة]?|اربع[هة]?|3|4)\s*[اأ]رقام)(?=\s|$)/g;

const digits = t => String(t || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٬/g, ',');
const norm = t => String(t || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const NUM = '(\\d+(?:,\\d{3})*(?:\\.\\d+)?)\\s*(الف|ألف|آلاف|الاف|k)?';
const amount = (n, unit) => Math.round(Number(n.replace(/,/g, '')) * (unit ? 1000 : 1));
const PRICE = {
  som: `(?:سوم[يها]*|مسيومه?|وصلت?|سيمت)\\s*(?:ب|على|:)?\\s*${NUM}`,
  last: `(?:[اآ]خر\\s*(?:سعر|حد|شي)|الحد|حدها|حدي|نهائي)\\s*(?:ب|:)?\\s*${NUM}`,
  asking: `(?:السعر|سعرها|سعره|بسعر|المطلوب|مطلوب|للبيع\\s*ب)\\s*(?:ب|:)?\\s*${NUM}`,
};
const found = (texts, kind) => texts.flatMap(t => [...digits(t).matchAll(new RegExp(PRICE[kind], 'gi'))]
  .filter(m => !/ممشا|ممشي|ممشى|عداد|ماشي/.test(m.input.slice(Math.max(0, m.index - 15), m.index)))
  .map(m => amount(m[1], m[2])));
// «15,000 ريال» بدون كلمة قبلها، إلا رسوم النقل والتجديد
const riyals = t => [...digits(t).matchAll(new RegExp(`${NUM}\\s*ريال`, 'gi'))]
  .filter(m => !/رسوم|استمار|نقل|تجديد|فحص|تامين|تأمين/.test(m.input.slice(Math.max(0, m.index - 25), m.index)))
  .map(m => amount(m[1], m[2]));

function parseRequest(text) {
  let q = ' ' + digits(text).trim() + ' ';
  if (/^\s*(?:ابي |أبي |عطني |ارسل |أرسل )?(?:زياده|زيادة|المزيد|كمان|غيرها|كمل)(?: بعد)?\s*$/.test(q)) return { more: true };
  let min = null, max = null, city = null, count = null;
  const take = (re, fn) => { q = q.replace(re, (...m) => { fn(...m); return ' '; }); };
  take(new RegExp(`(?:السعر\\s*)?(?:من|بين)\\s*${NUM}\\s*(?:الى|إلى|الين|الي|لين|حتى|و|-|ل)\\s*${NUM}`, 'i'), (_, a, au, b, bu) => { min = amount(a, au || (Number(a.replace(/,/g, '')) < 1000 ? bu : '')); max = amount(b, bu); });
  take(new RegExp(`(?:تحت|[أا]قل من|بحدود|ميزانيتي|ما يزيد عن)\\s*${NUM}`, 'i'), (_, n, u) => { max = amount(n, u); });
  take(new RegExp(`(?:السعر\\s*)?(?:فوق|[أا]كثر من|[أا]على من|من)\\s*${NUM}`, 'i'), (_, n, u) => { min = amount(n, u); });
  for (const c of CITIES) {
    const re = new RegExp(`(^|\\s)(?:(?:في|ب)\\s+${c}|ب${c})(?=\\s|$)`);
    if (re.test(q)) { city = c; q = q.replace(re, ' '); break; }
  }
  const flat = norm(q);
  for (const n of [3, 4, 1, 2]) if (COUNT[n].test(flat)) { count = n; break; }
  // «سيارة لوحتها ثلاثية» = السيارة للبيع، مو اللوحة
  const car = /(^|\s)(?:ال)?سيار[هة]/.test(q) && !/لوح[هة]\s+(?:ال)?سيار/.test(q);
  const plate = !car && (/لوح/.test(q) || count !== null);
  const FILLER = new Set('شوف دور ابحث ابي ابغي ابغا ابغى لي عن ريال ريالات الف الاف مثلا حتي لو للبيع بيع السعر سعر سعرها سعره بسعر ارقام رقم حروف الي الين لين من حدود تقريبا شي وش اي فيه كل جميع ممكن يكون تكون مع معها عليها اللي الي فيها وابي واللي انا ارسل عطني اعطني وريني هات لو سمحت يعني بس شرط ماهي ما مو هي و'.split(' '));
  q = q.replace(COUNT_WORDS, ' ')
    .split(/\s+/).filter(w => w && !FILLER.has(norm(w).replace(/^و(?=ال)/, '')) && !/^(?:ال)?(?:لوح|سيار|مميز)/.test(norm(w))).join(' ');
  return { q, min, max, city, car, plate, count };
}

async function gql(query, variables, fetcher, whole) {
  const res = await fetcher(HARAJ, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error('haraj ' + res.status);
  const out = await res.json();
  if (out.errors || !out.data) throw new Error('haraj query');
  return whole ? out.data.r : out.data.r.items;
}

const countName = { 1: 'رقم واحد', 2: 'ثنائية', 3: 'ثلاثية', 4: 'رباعية' };
// عدد أرقام اللوحة: من الكلام («ثلاثية») أو من «ح ب ق 123»
function hasCount(text, n) {
  const t = norm(digits(text));
  if (COUNT[n].test(t)) return true;
  return [...t.matchAll(/(?:^|[^ء-ي])(?:[ء-ي] ){2}[ء-ي]\W{0,8}((?:\d ?){1,4})(?!\d)/g)].some(m => m[1].replace(/ /g, '').length === n);
}

// إعلانات القطع تنحذف من نتائج السيارات إلا لو طلبتها
const PARTS = /تشليح|قطع غيار|مكينه|(^|\s)قير|شمعه|شمعات|مروحه|وجهيه|وجهيات|كشاف|رفرف|كبوت|مرايه|طبلون|رديتر|كمبروسر|دركسون|اصطب|صدام|جنوط|اكسسوار|شاشه/;
function matches(x, r) {
  const text = norm(`${x.title} ${x.bodyTEXT || ''}`);
  const tags = norm((x.tags || []).join(' '));
  if (/تم البيع|منتهي بالبيع|انباعت/.test(text)) return false;
  // إعلانات «نشتري/مطلوب شراء» مو للبيع
  if (/(^|\s)(?:نشتري|اشتري|شراء|ابحث عن|مطلوب لوح|مطلوب سيار)/.test(norm(x.title))) return false;
  if (r.city && norm(x.city) !== norm(r.city)) return false;
  const isPlate = /لوحه مميزه|لوحات/.test(tags) || /^\W*(?:للبيع )?لوح/.test(norm(x.title));
  if (r.plate) {
    // «لوحة أم» حقت الكمبيوتر وأمثالها مو لوحة سيارة
    if (!/لوحه مميزه|لوحات/.test(tags) && !(/لوح/.test(norm(x.title)) && /خصوصي|نقل|ابشر|سياره|ارقام/.test(text))) return false;
    if (/تشليح|(^|\s)مكينه/.test(text)) return false;
  } else {
    if (isPlate) return false;
    if (!PARTS.test(norm(r.q)) && (/قطع غيار/.test(tags) || PARTS.test(norm(x.title)))) return false;
    if (r.car && !/سيارات/.test(tags)) return false;
  }
  if (r.count && (r.car ? !(/لوح/.test(text) && hasCount(text, r.count)) : !hasCount(text, r.count))) return false;
  // في السيارات: كلمات الطلب لازم تكون في العنوان أو القسم، مو مجرد ذكر بالوصف
  const where = r.plate || r.car ? text + ' ' + tags : norm(x.title) + ' ' + tags;
  return norm(r.q).split(' ').filter(Boolean).every(w => where.includes(w));
}

function price(x, comments, mine = comments) {
  const own = [x.title, x.bodyTEXT], all = [...own, ...comments];
  const listed = Number(digits(x.price && x.price.formattedPrice).replace(/,/g, '')) || 0;
  const som = found(all, 'som');
  // أقل من 100 غالبًا بالآلاف («السوم 22»)
  const fix = v => (v && v < 100 ? v * 1000 : v || null);
  const p = {
    asking: fix(listed > 1 ? listed : found(own, 'asking').pop() || own.flatMap(riyals).pop()),
    last: fix(found([...own, ...mine], 'last').pop()),
    som: fix(som.length ? Math.max(...som) : null),
  };
  // نشيل الأرقام غير المنطقية: أرقام جوال، أو ممشى وموديل (لوحة أقل من 500، سيارة أقل من 2000)
  const low = /لوح/.test(norm(x.title)) ? 500 : 2000;
  for (const k of ['asking', 'last', 'som']) if (p[k] < low || p[k] > 5000000) p[k] = null;
  // سوم أقل بكثير من سعر البائع غالبًا على قطعة أو على اللوحة بس
  if (p.asking && p.som < p.asking * 0.4) p.som = null;
  p.value = p.asking || p.last || p.som;
  return p;
}

const HIDDEN = /الرد محذوف|رد خاص/;
async function readComments(id, fetcher) {
  const all = [];
  for (let p = 1; p <= 3; p++) {
    const r = await gql(COMMENTS, { id, p }, fetcher, true);
    all.push(...r.items);
    if (!r.pageInfo || !r.pageInfo.hasNextPage) break;
  }
  return all;
}
const short = t => String(t).replace(/\(.*?يظهر للمعلن.*?\)/g, '').replace(/\s+/g, ' ').trim().slice(0, 90);
function summarize(x, list) {
  const visible = list.filter(c => !HIDDEN.test(c.body));
  const mine = visible.filter(c => c.authorUsername === x.authorUsername);
  const others = visible.filter(c => c.authorUsername !== x.authorUsername);
  const said = norm(mine.map(c => c.body).join(' '));
  return {
    status: /موجود|متوفر|للحين|باقي/.test(said) ? 'البائع يقول موجود' : '',
    count: list.length,
    sold: mine.some(c => /تم البيع|انباعت|انتهي البيع|مباعه/.test(norm(c.body))),
    seller: mine.length ? short(mine[mine.length - 1].body) : '',
    buyers: others.slice(-2).map(c => short(c.body)).filter(Boolean),
  };
}

async function pool(items, size, fn) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

// يرجع كل المطابق مرتب بالأحدث، مع أسعاره
async function search(r, fetcher) {
  const words = r.q;
  const queries = r.car && r.count ? [`${words} لوحة ${countName[r.count]}`, `${words} لوحة ${r.count} ارقام`, `${words} لوحة مميزة`]
    : r.plate ? [`${words} لوحة ${r.count ? countName[r.count] : ''}`, r.count > 2 ? `لوحة ${r.count} ارقام` : 'لوحة مميزة']
    : [words || 'سيارة للبيع'];
  const jobs = queries.flatMap(q => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(p => [SEARCH, q.replace(/\s+/g, ' ').trim(), p]));
  if (!r.plate) jobs.push(...words.split(' ').filter(w => w && !/^\d+$/.test(w)).slice(0, 2).flatMap(w => [1, 2, 3, 4].map(p => [TAG, w, p])));
  if (r.plate) jobs.push(...[1, 2, 3].map(p => [TAG, 'لوحات مميزة', p]));
  const pages = [];
  await pool(jobs.map((j, i) => [j, i]), 10, async ([[query, q, p], i]) => {
    pages[i] = await gql(query, { q, p }, fetcher).then(value => ({ value }), reason => ({ reason }));
  });
  if (pages.every(p => p.reason)) throw pages[0].reason;
  const seen = new Map();
  pages.forEach(p => (p.value || []).forEach(x => { if (matches(x, r)) seen.set(x.id, x); }));
  const ads = [...seen.values()].sort((a, b) => b.updateDate - a.updateDate).slice(0, 250)
    .map(x => ({ id: x.id, title: x.title, city: x.city, url: x.URL, images: (x.imagesList || []).slice(0, 3), raw: x, ...price(x, []) }));
  // نقرا تعليقات كل إعلان قبل ما نرسله
  await pool(ads, 20, async a => {
    const list = a.raw.commentCount ? await readComments(a.id, fetcher).catch(() => null) : [];
    if (!list) { a.unread = true; return; }
    a.talk = summarize(a.raw, list);
    const visible = list.filter(c => !HIDDEN.test(c.body));
    Object.assign(a, price(a.raw, visible.map(c => c.body), visible.filter(c => c.authorUsername === a.raw.authorUsername).map(c => c.body)));
  });
  const live = ads.filter(a => !a.talk || !a.talk.sold);
  ads.length = 0;
  ads.push(...live);
  r.stats = { matched: ads.length, unpriced: ads.filter(a => !a.value).length };
  if (!r.min && !r.max) return ads;
  return ads.filter(a => a.value && (!r.min || a.value >= r.min) && (!r.max || a.value <= r.max));
}

const money = n => n.toLocaleString('en-US');
const median = ads => {
  const v = ads.map(a => a.value).filter(Boolean).sort((a, b) => a - b);
  return v.length < 4 ? null : Math.round((v[Math.floor((v.length - 1) / 2)] + v[Math.ceil((v.length - 1) / 2)]) / 2);
};
function caption(a, mid) {
  const prices = [a.asking && `السعر ${money(a.asking)}`, a.som && `السوم ${money(a.som)}`, a.last && `الحد ${money(a.last)}`].filter(Boolean).join(' · ');
  const diff = mid && a.value ? Math.round((a.value - mid) / mid * 100) : null;
  const vs = diff === null ? '' : Math.abs(diff) <= 10 ? '\n⚖️ قريب من متوسط المعروض' : `\n${diff < 0 ? '🟢 أقل' : '🔴 أعلى'} من متوسط المعروض ${Math.abs(diff)}%`;
  const t = a.talk;
  const talk = a.unread ? '💬 ما قدرت أقرا التعليقات' : !t || !t.count ? '💬 ما فيه تعليقات'
    : [`💬 ${t.count} تعليق${t.status ? ' · ✅ ' + t.status : ''}`, t.seller && `البائع: ${t.seller}`, t.buyers.length && `الناس: ${t.buyers.join(' | ')}`].filter(Boolean).join('\n');
  const days = a.raw && Math.max(0, Math.floor((Date.now() / 1000 - a.raw.updateDate) / 86400));
  const age = days === undefined ? '' : ` · ${days ? `قبل ${days} يوم` : 'اليوم'}`;
  return `${String(a.title).trim().slice(0, 100)}\n📍 ${a.city || '-'}${age}\n💰 ${prices || 'ما فيه سعر مكتوب'}${vs}\n${talk}\nhttps://haraj.com.sa/${a.url}`.slice(0, 1020);
}

const sha = t => crypto.createHash('sha256').update(t).digest('hex');

// يرجع رقم صاحب البوت، ويحجزه لأول مرسل. بدون تخزين يرجع null
const ownerKey = env => 'mali:tg:owner:' + sha(env.TELEGRAM_BOT_TOKEN).slice(0, 16);
async function redis(commands, env, fetcher) {
  const pick = re => env[Object.keys(env).find(k => re.test(k) && env[k] && !/READ_ONLY/i.test(k))] || '';
  let url = pick(/REST_API_URL$|REDIS_REST_URL$/i), token = pick(/REST_API_TOKEN$|REDIS_REST_TOKEN$/i);
  const m = pick(/(^|_)(REDIS_URL|KV_URL)$/i).match(/^rediss?:\/\/[^:]*:([^@]+)@([^:/]+\.upstash\.io)/i);
  if (m) { url = url || 'https://' + m[2]; token = token || decodeURIComponent(m[1]); }
  if (!url || !token) return null;
  const r = await fetcher(url.replace(/\/$/, '') + '/multi-exec', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if (!r.ok) throw new Error('storage ' + r.status);
  return r.json();
}
async function claimOwner(id, env, fetcher) {
  const out = await redis([['SET', ownerKey(env), String(id), 'NX'], ['GET', ownerKey(env)]], env, fetcher);
  return out && out[1].result;
}
// قراءة فقط، ما تحجز البوت لأحد
async function claimOwnerCheck(env, fetcher) {
  try {
    const out = await redis([['GET', ownerKey(env)]], env, fetcher);
    return !out ? 'غير مربوط' : out[0].result ? 'يشتغل، البوت له صاحب' : 'يشتغل، ما أحد حجز البوت';
  } catch (e) { return 'خطأ ' + e.message; }
}

const describe = r => [r.car ? 'سيارة' : r.plate ? 'لوحة' : '', r.count && (r.car ? 'بلوحة ' : '') + countName[r.count], r.q && `«${r.q}»`,
  r.min && `من ${money(r.min)}`, r.max && `إلى ${money(r.max)}`, r.city && `في ${r.city}`].filter(Boolean).join(' ');

// يرسل دفعة إعلانات بصورها، ويحفظ اللي انعرض عشان «زيادة» ما يكرره
async function answer(text, request, { send, api, env, fetcher }) {
  const key = 'mali:tg:last:' + sha(env.TELEGRAM_BOT_TOKEN).slice(0, 16);
  let shown = [];
  if (request.more) {
    const saved = await redis([['GET', key]], env, fetcher).then(o => o && JSON.parse(o[0].result)).catch(() => null);
    if (!saved) return send('ما عندي بحث سابق أكمل عليه. اكتب وش تدور.');
    text = saved.text;
    shown = saved.shown;
    request = parseRequest(text);
  }
  let ads;
  try { ads = await search(request, fetcher); }
  catch (e) { return send('ما قدرت أوصل لحراج الحين، جرّب بعد شوي.'); }
  const fresh = ads.filter(a => !shown.includes(a.id));
  const understood = describe(request);
  if (!fresh.length) return send(shown.length ? 'خلصت، ما عندي إعلانات جديدة على هالبحث.' : `فهمت طلبك: ${understood}\n${request.stats.matched ? `لقيت ${request.stats.matched} إعلان مطابق، لكن ولا واحد سعره في حدودك (${request.stats.unpriced} منها بدون سعر).` : 'ما لقيت إعلان يطابق هالكلمات.'}`);
  const mid = median(ads);
  const batch = fresh.slice(0, BATCH);
  for (const a of batch) {
    const text = caption(a, mid);
    let ok = false;
    if (a.images.length) ok = await api('sendPhoto', { photo: a.images[0], caption: text });
    if (!ok) await send(text);
  }
  const state = JSON.stringify({ text, shown: [...shown, ...batch.map(a => a.id)].slice(-600) });
  await redis([['SET', key, state, 'EX', String(7 * 86400)]], env, fetcher).catch(() => {});
  const rest = fresh.length - batch.length;
  await send(`🔎 ${understood}\n${mid ? `📊 متوسط المعروض في حراج لهالبحث: ${money(mid)} (من ${ads.filter(a => a.value).length} إعلان)\n` : ''}${rest ? `باقي ${rest}. أرسل «زيادة».` : 'هذي كلها.'}\nالأرقام من كلام البائع والتعليقات، تأكد منها.`);
}

module.exports = async (req, res, deps = {}) => {
  const env = deps.env || process.env;
  const fetcher = deps.fetch || fetch;
  res.setHeader('Cache-Control', 'no-store');
  const done = code => { res.statusCode = code; res.end(); };
  const say = (code, text) => { res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.statusCode = code; res.end(text); };
  if (!env.TELEGRAM_BOT_TOKEN) return say(503, 'TELEGRAM_BOT_TOKEN ناقص. ضيفه في Vercel ثم Redeploy.');
  const secret = env.TELEGRAM_SECRET || sha('haraj:' + env.TELEGRAM_BOT_TOKEN);
  if (req.method === 'GET' && /[?&]setup(=|&|$)/.test(req.url || '')) {
    const host = env.VERCEL_PROJECT_PRODUCTION_URL || req.headers.host;
    try {
      const r = await fetcher(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/setWebhook`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: `https://${host}/api/telegram`, secret_token: secret, allowed_updates: ['message'] }),
      });
      const out = await r.json();
      return out.ok ? say(200, 'تم الربط ✅ ارجع لتيليجرام وأرسل للبوت أي رسالة.') : say(502, 'تيليجرام رفض الربط، تأكد من الرمز.');
    } catch (e) { return say(502, 'ما قدرت أوصل لتيليجرام، جرّب مرة ثانية.'); }
  }
  // يناديه GitHub Actions وكرون Vercel. ما يرسل إلا المستحق، وكل شي مرة وحدة
  if (req.method === 'GET' && /[?&]tick(=|&|$)/.test(req.url || '')) {
    try {
      const store = commands => redis(commands, env, fetcher);
      const owner = env.TELEGRAM_OWNER_ID || await store([['GET', ownerKey(env)]]).then(o => o && o[0].result);
      const sendTo = (chat_id, text) => fetcher(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id, text }),
      });
      return say(200, 'tick ' + await secretary.tick({ sendTo, env, redis: store, owner }));
    } catch (e) { return say(500, 'tick failed'); }
  }
  // فحص: وش يقول تيليجرام عن الربط (بدون أي أسرار)
  if (req.method === 'GET' && /[?&]status(=|&|$)/.test(req.url || '')) {
    try {
      const r = await fetcher(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/getWebhookInfo`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      const i = (await r.json()).result || {};
      const storage = env.TELEGRAM_OWNER_ID ? 'غير مطلوب' : await claimOwnerCheck(env, fetcher);
      const me = await fetcher(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/getMe`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then(x => x.json()).catch(() => ({}));
      const write = await redis([['SET', 'mali:tg:ping', '1', 'EX', '60']], env, fetcher)
        .then(o => !o ? 'غير مربوط' : o[0].error ? 'خطأ ' + o[0].error.slice(0, 80) : 'تمام').catch(e => 'خطأ ' + e.message);
      const haraj = await gql(SEARCH, { q: 'لوحة', p: 1 }, fetcher).then(x => 'تمام (' + x.length + ')').catch(e => 'خطأ ' + e.message);
      const feed = await secretary.news('السعودية', fetcher).then(x => 'تمام (' + x.length + ')').catch(e => 'خطأ ' + e.message);
      const last = await redis([['GET', 'mali:tg:trace']], env, fetcher).then(o => (o && o[0].result) || 'لا يوجد').catch(() => 'غير معروف');
      return say(200, `الرابط: ${i.url || 'غير مربوط'}\nرسائل معلقة: ${i.pending_update_count || 0}\nآخر خطأ: ${i.last_error_message || 'لا يوجد'}\nالتخزين: ${storage}\nالبوت: @${(me.result || {}).username || '?'}\nالكتابة: ${write}\nحراج: ${haraj}\nالأخبار: ${feed}\nآخر رسالة: ${last}`);
    } catch (e) { return say(502, 'ما قدرت أوصل لتيليجرام.'); }
  }
  if (req.method !== 'POST') return done(405);
  if (req.headers['x-telegram-bot-api-secret-token'] !== secret) return done(401);
  // أثر آخر رسالة لصفحة الفحص (بدون نص الرسالة)
  const trace = step => redis([['SET', 'mali:tg:trace', `${new Date().toISOString().slice(11, 19)}Z ${step}`, 'EX', '86400']], env, fetcher).catch(() => {});
  const msg = req.body && req.body.message;
  if (!msg || !msg.text || msg.chat.type !== 'private') { await trace('وصلت بدون نص: ' + typeof req.body); return done(200); }
  await trace('وصلت');
  const api = async (method, body) => {
    const r = await fetcher(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: msg.chat.id, ...body }),
    });
    const why = r.ok ? '' : await r.json().then(o => o.description).catch(() => r.status);
    await trace(r.ok ? 'انرسل الرد' : 'تيليجرام رفض الرد: ' + why);
    return r.ok;
  };
  const send = text => api('sendMessage', { text, link_preview_options: { is_disabled: true } });
  try {
    let owner = env.TELEGRAM_OWNER_ID;
    if (!owner) owner = await claimOwner(msg.from.id, env, fetcher).catch(e => { console.error('telegram storage:', e.message); return null; });
    if (!owner) await send(`رقمك: ${msg.from.id}\nضيفه في Vercel باسم TELEGRAM_OWNER_ID وأعد النشر.`);
    else if (String(msg.from.id) !== String(owner)) await send('هذا بوت خاص.');
    else if (!await secretary.handle(msg.text, { send, env, fetcher, chat: msg.chat.id, redis: c => redis(c, env, fetcher) })) {
      const request = parseRequest(msg.text);
      if (msg.text.startsWith('/') || !(request.more || request.q || request.plate || request.car)) await send(secretary.HELP);
      else await answer(msg.text, request, { send, api, env, fetcher });
    }
  } catch (e) { console.error('telegram failed:', e.name); await trace('خطأ: ' + e.name + ' ' + String(e.message).slice(0, 80)); }
  done(200);
};
Object.assign(module.exports, { parseRequest, search, caption, median, matches, price, summarize });
