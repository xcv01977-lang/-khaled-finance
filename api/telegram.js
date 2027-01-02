// بوت تيليجرام لحراج: ترسل له طلبك ويرد بالإعلانات وأسعارها وسومها.
// يكفي متغير واحد في Vercel: TELEGRAM_BOT_TOKEN، ثم افتح /api/telegram?setup مرة وحدة.
// أول من يراسل البوت يصير صاحبه (ينحفظ في Upstash). TELEGRAM_OWNER_ID يغني عن التخزين.
const crypto = require('crypto');
const HARAJ = 'https://graphql.haraj.com.sa/';
const FIELDS = 'id title bodyTEXT price{formattedPrice} commentCount city updateDate URL';
const SEARCH = `query($q:String!,$p:Int){r:search(search:$q,page:$p){items{${FIELDS}}}}`;
const TAG = `query($q:String!,$p:Int){r:posts(tag:$q,page:$p,limit:30){items{${FIELDS}}}}`;
const COMMENTS = 'query($id:Int!){r:comments(postId:$id,page:1){items{body}}}';
const CITIES = ['الرياض', 'جده', 'جدة', 'مكه', 'مكة', 'المدينه', 'المدينة', 'الشرقيه', 'الشرقية', 'الدمام', 'القصيم', 'أبها', 'الطايف', 'الطائف', 'تبوك', 'حائل', 'جيزان', 'نجران', 'الباحة', 'الجوف', 'ينبع'];
// تنحذف من النتائج إلا لو طلبتها أنت
const PARTS = /تشليح|قطع غيار|مكينه|(^|\s)قير|شمعه|شمعات|اكسسوار|شاشه/;
const HELP = 'أرسل لي وش تدور، مثل:\n• لوحة ثنائية تحت 15 الف\n• لوحة ح ب ق\n• لكزس 2015 في الرياض تحت 60 الف';

const digits = t => String(t || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٬/g, ',');
const norm = t => String(t || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const NUM = '(\\d+(?:,\\d{3})*(?:\\.\\d+)?)\\s*(الف|ألف|آلاف|الاف|k)?';
const amount = (n, unit) => Math.round(Number(n.replace(/,/g, '')) * (unit ? 1000 : 1));
const PRICE = {
  som: `(?:سوم[يها]*|مسيومه?|وصلت?|سيمت)\\s*(?:ب|على|:)?\\s*${NUM}`,
  last: `(?:[اآ]خر\\s*(?:سعر|حد|شي)|الحد|نهائي)\\s*(?:ب|:)?\\s*${NUM}`,
  asking: `(?:السعر|المطلوب|للبيع\\s*ب)\\s*(?:ب|:)?\\s*${NUM}`,
};
const found = (texts, kind) => texts.flatMap(t => [...digits(t).matchAll(new RegExp(PRICE[kind], 'gi'))].map(m => amount(m[1], m[2])));

function parseRequest(text) {
  let q = digits(text).trim();
  let max = null, city = null;
  q = q.replace(new RegExp(`(?:تحت|أقل من|اقل من|بحدود|ميزانيتي)\\s*${NUM}`, 'i'), (_, n, unit) => { max = amount(n, unit); return ' '; });
  for (const c of CITIES) {
    const re = new RegExp(`(^|\\s)(?:(?:في|ب)\\s+${c}|ب${c})(?=\\s|$)`);
    if (re.test(q)) { city = c; q = q.replace(re, ' '); break; }
  }
  q = q.replace(/(^|\s)(?:دور|ابحث|أبحث|ابي|أبي|أبغى|ابغى|لي|عن|ريال)(?=\s|$)/g, ' ').replace(/(^|\s)(?:دور|ابحث|لي|عن)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  return { q, max, city };
}

async function gql(query, variables, fetcher) {
  const res = await fetcher(HARAJ, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error('haraj ' + res.status);
  const out = await res.json();
  if (out.errors || !out.data) throw new Error('haraj query');
  return out.data.r.items;
}

async function search({ q, max, city }, fetcher) {
  const plate = /لوح/.test(q);
  const jobs = [1, 2, 3, 4, 5, 6, 7, 8].map(p => gql(SEARCH, { q, p }, fetcher));
  if (plate) jobs.push(gql(TAG, { q: 'لوحات مميزة', p: 1 }, fetcher));
  const pages = await Promise.allSettled(jobs);
  if (pages.every(p => p.status === 'rejected')) throw pages[0].reason;
  // كلمات الطلب لازم تكون في الإعلان (قسم اللوحات يرجع كل شي)
  const words = norm(q).split(' ').filter(w => w && !/^(ال)?لوح/.test(w) && !/^(ال)?(ثنايي|ثنائي|مميز)/.test(w));
  const seen = new Map();
  pages.forEach((p, i) => (p.value || []).forEach(x => {
    const text = norm(`${x.title} ${x.bodyTEXT || ''}`);
    if (/تم البيع|منتهي بالبيع/.test(text)) return;
    if (!plate && !PARTS.test(norm(q)) && PARTS.test(norm(x.title))) return;
    if (city && norm(x.city) !== norm(city)) return;
    if (plate && !/لوح/.test(norm(x.title + ' ' + (x.bodyTEXT || '')))) return;
    if (i === 8 && !words.every(w => text.includes(w))) return;
    if (/ثنا[ئي]/.test(q) && !/ثنا|رقمين|(^|\D)\d{2}(\D|$)/.test(digits(text))) return;
    seen.set(x.id, x);
  }));
  const top = [...seen.values()].sort((a, b) => b.updateDate - a.updateDate).slice(0, 30);
  const ads = await Promise.all(top.map(async x => {
    const comments = x.commentCount ? (await gql(COMMENTS, { id: x.id }, fetcher).catch(() => [])).map(c => c.body) : [];
    const texts = [x.title, x.bodyTEXT, ...comments];
    const listed = Number(digits(x.price && x.price.formattedPrice).replace(/,/g, '')) || 0;
    const som = found(texts, 'som');
    return {
      url: x.URL, title: x.title, city: x.city,
      asking: listed > 1 ? listed : found(texts, 'asking').pop() || null,
      last: found(texts, 'last').pop() || null,
      som: som.length ? Math.max(...som) : null,
    };
  }));
  if (!max) return ads;
  // رقم أقل من 100 غالبًا بالآلاف («السوم 22»)
  const value = a => { const v = a.asking || a.last || a.som; return v && v < 100 ? v * 1000 : v; };
  return ads.filter(a => !value(a) || value(a) <= max).sort((a, b) => !value(a) - !value(b));
}

function format(req, ads) {
  if (!ads.length) return `ما لقيت شي على «${req.q}». جرّب كلمات أقل أو ارفع الميزانية.`;
  const money = n => n.toLocaleString('en-US');
  const rows = ads.slice(0, 10).map((a, i) => {
    const money2 = n => money(n) + (n < 100 ? ' (غالبًا ألف)' : '');
    const prices = [a.asking && `السعر ${money2(a.asking)}`, a.som && `السوم ${money2(a.som)}`, a.last && `آخر سعر ${money2(a.last)}`].filter(Boolean).join(' · ');
    return `${i + 1}) ${String(a.title).trim().slice(0, 80)} — ${a.city || '-'}\n${prices || 'ما فيه سعر مكتوب'}\nhttps://haraj.com.sa/${a.url}`;
  });
  return `نتائج «${req.q}»${req.max ? ` تحت ${money(req.max)}` : ''}${req.city ? ` في ${req.city}` : ''}:\n\n${rows.join('\n\n')}\n\nالأرقام من كلام البائع والتعليقات، تأكد منها قبل ما تشتري.`;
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
      const last = await redis([['GET', 'mali:tg:trace']], env, fetcher).then(o => (o && o[0].result) || 'لا يوجد').catch(() => 'غير معروف');
      return say(200, `الرابط: ${i.url || 'غير مربوط'}\nرسائل معلقة: ${i.pending_update_count || 0}\nآخر خطأ: ${i.last_error_message || 'لا يوجد'}\nالتخزين: ${storage}\nالبوت: @${(me.result || {}).username || '?'}\nالكتابة: ${write}\nحراج: ${haraj}\nآخر رسالة: ${last}`);
    } catch (e) { return say(502, 'ما قدرت أوصل لتيليجرام.'); }
  }
  if (req.method !== 'POST') return done(405);
  if (req.headers['x-telegram-bot-api-secret-token'] !== secret) return done(401);
  // أثر آخر رسالة لصفحة الفحص (بدون نص الرسالة)
  const trace = step => redis([['SET', 'mali:tg:trace', `${new Date().toISOString().slice(11, 19)}Z ${step}`, 'EX', '86400']], env, fetcher).catch(() => {});
  const msg = req.body && req.body.message;
  if (!msg || !msg.text || msg.chat.type !== 'private') { await trace('وصلت بدون نص: ' + typeof req.body); return done(200); }
  await trace('وصلت');
  const send = async text => {
    const r = await fetcher(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: msg.chat.id, text, link_preview_options: { is_disabled: true } }),
    });
    const why = r.ok ? '' : await r.json().then(o => o.description).catch(() => r.status);
    await trace(r.ok ? 'انرسل الرد' : 'تيليجرام رفض الرد: ' + why);
  };
  try {
    let owner = env.TELEGRAM_OWNER_ID;
    if (!owner) owner = await claimOwner(msg.from.id, env, fetcher).catch(e => { console.error('telegram storage:', e.message); return null; });
    if (!owner) await send(`رقمك: ${msg.from.id}\nضيفه في Vercel باسم TELEGRAM_OWNER_ID وأعد النشر.`);
    else if (String(msg.from.id) !== String(owner)) await send('هذا بوت خاص.');
    else {
      const request = parseRequest(msg.text);
      if (msg.text.startsWith('/') || !request.q) await send(HELP);
      else {
        let reply;
        try { reply = format(request, await search(request, fetcher)); }
        catch (e) { reply = 'ما قدرت أوصل لحراج الحين، جرّب بعد شوي.'; }
        await send(reply);
      }
    }
  } catch (e) { console.error('telegram failed:', e.name); await trace('خطأ: ' + e.name + ' ' + String(e.message).slice(0, 80)); }
  done(200);
};
Object.assign(module.exports, { parseRequest, search, format });
