// السكرتير: ذاكرة ومهام وتذكيرات وأذكار وأخبار. كله في Upstash، بدون ذكاء مدفوع.
const KSA = 3 * 3600e3;
const NEWS = 'https://news.google.com/rss';
const LANG = 'hl=ar&gl=SA&ceid=SA:ar';
const FEEDS = {
  'السعودية': `${NEWS}/headlines/section/geo/SA?${LANG}`,
  'العالم': `${NEWS}/headlines/section/topic/WORLD?${LANG}`,
  'الرياضة': `${NEWS}/headlines/section/topic/SPORTS?${LANG}`,
};

const MORNING = `🌅 أذكار الصباح

• آية الكرسي (مرة)
• قل هو الله أحد، والفلق، والناس (3 مرات)
• «أصبحنا وأصبح الملك لله، والحمد لله، لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير»
• سيد الاستغفار: «اللهم أنت ربي لا إله إلا أنت، خلقتني وأنا عبدك، وأنا على عهدك ووعدك ما استطعت، أعوذ بك من شر ما صنعت، أبوء لك بنعمتك علي وأبوء بذنبي فاغفر لي فإنه لا يغفر الذنوب إلا أنت»
• «بسم الله الذي لا يضر مع اسمه شيء في الأرض ولا في السماء وهو السميع العليم» (3)
• «رضيت بالله ربا، وبالإسلام دينا، وبمحمد ﷺ نبيا» (3)
• «سبحان الله وبحمده» (100)`;
const EVENING = MORNING.replace('🌅 أذكار الصباح', '🌙 أذكار المساء').replace('«أصبحنا وأصبح الملك لله', '«أمسينا وأمسى الملك لله')
  .replace('«سبحان الله وبحمده» (100)', '«أعوذ بكلمات الله التامات من شر ما خلق» (3)\n• «سبحان الله وبحمده» (100)');

const HELP = `أنا سكرتيرك 🤝

📝 احفظ رقم لوحتي ح ب ق 123
🧠 وش تعرف عني · انس 2
✅ مهمة أجدد الاستمارة · مهامي · تم 1
⏰ ذكرني بكرة 9 ص أتصل على المعقب
⏰ ذكرني بعد 30 دقيقة أطلع
📰 الأخبار · أخبار الرياضة · أخبار العالم
🤲 أذكار الصباح · أذكار المساء
🚗 لوحة ثنائية من 10 الى 20 الف · سيارة لوحة ثلاثية · لكزس 2015 · زيادة`;

const digits = t => String(t || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const ksaTime = ms => new Date(ms + KSA).toISOString().slice(0, 16).replace('T', ' ');

// «ذكرني بكرة الساعة 9 م كذا» ← { at, text }
function parseReminder(raw, now = Date.now()) {
  let t = digits(raw).replace(/^\s*ذكرني\s*/, '');
  const rel = t.match(/^(?:بعد)\s+(\d+)?\s*(دقيقه|دقيقة|دقايق|دقائق|ساعه|ساعة|ساعتين|ساعات|يوم|يومين|ايام|أيام)\s*/);
  if (rel) {
    const unit = /دق/.test(rel[2]) ? 60e3 : /ساع/.test(rel[2]) ? 3600e3 : 864e5;
    const n = /تين|ومين/.test(rel[2]) ? 2 : Number(rel[1] || 1);
    return { at: now + n * unit, text: t.slice(rel[0].length).trim() || 'تذكير' };
  }
  let day = null;
  t = t.replace(/(^|\s)(بكرة|بكره|بكرا|غدا|غدًا|اليوم)(?=\s|$)/, (_, a, w) => { day = w === 'اليوم' ? 0 : 1; return ' '; });
  const clock = t.match(/(?:^|\s)(?:الساعة|الساعه)?\s*(\d{1,2})(?::(\d{2}))?\s*(صباحا|الصبح|ص|مساء|المغرب|العصر|الليل|بالليل|م)?(?=\s|$)/);
  if (!clock) return null;
  let h = Number(clock[1]);
  const m = Number(clock[2] || 0), half = clock[3] || '';
  if (h > 23 || m > 59) return null;
  if (/^(م|مساء|المغرب|العصر|الليل|بالليل)$/.test(half) && h < 12) h += 12;
  if (/^(ص|صباحا|الصبح)$/.test(half) && h === 12) h = 0;
  const local = new Date(now + KSA);
  let at = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + (day || 0), h, m) - KSA;
  // بدون ص/م: أقرب وقت جاي
  if (at <= now && !half && h < 12 && at + 12 * 3600e3 > now) at += 12 * 3600e3;
  if (at <= now) at += 864e5;
  const text = t.replace(clock[0], ' ').replace(/\s+/g, ' ').trim();
  return { at, text: text || 'تذكير' };
}

const decode = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
async function news(topic, fetcher) {
  const res = await fetcher(FEEDS[topic], { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error('news ' + res.status);
  const xml = await res.text();
  return [...xml.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>[\s\S]*?<link>([\s\S]*?)<\/link>/g)].slice(0, 6)
    .map(m => ({ title: decode(m[1]).trim(), link: decode(m[2]).trim() }));
}

// تخزين: قائمة واحدة لكل نوع
const keyFor = (env, kind) => `mali:tg:${kind}:` + require('crypto').createHash('sha256').update(env.TELEGRAM_BOT_TOKEN).digest('hex').slice(0, 16);
async function load(kind, env, redis) {
  const out = await redis([['GET', keyFor(env, kind)]]);
  if (!out) throw new Error('no storage');
  if (out[0].error) throw new Error(out[0].error);
  return out[0].result ? JSON.parse(out[0].result) : [];
}
const save = (kind, list, env, redis) => redis([['SET', keyFor(env, kind), JSON.stringify(list.slice(-200))]]);
const numbered = list => list.map((x, i) => `${i + 1}) ${x.text}`).join('\n');

// يرجع true إذا الرسالة أمر للسكرتير
async function handle(text, { send, env, redis, fetcher, chat }) {
  const t = text.trim();
  let m;
  if (/^(\/start|\/help|مساعده|مساعدة|هلا|هلا والله|مرحبا|السلام عليكم|وش تسوي)\s*$/.test(t)) { await send(HELP); return true; }
  if (/^(اذكار|أذكار|الاذكار|الأذكار)/.test(t)) { await send(/مسا/.test(t) ? EVENING : MORNING); return true; }
  if (/^(وش (ال)?[أا]خبار|[أا]خبار|ال[أا]خبار|ملخص ال[أا](خبار|حداث))/.test(t)) {
    const topics = Object.keys(FEEDS).filter(k => t.includes(k.replace(/^ال/, '')));
    for (const topic of topics.length ? topics : Object.keys(FEEDS)) {
      try {
        const items = await news(topic, fetcher);
        await send(`📰 ${topic}\n\n${items.map(i => `• ${i.title}\n${i.link}`).join('\n\n')}`);
      } catch (e) { await send(`ما قدرت أجيب أخبار ${topic} الحين.`); }
    }
    return true;
  }
  const isMemory = /^(احفظ|تذكر|سجل|وش تعرف عني|ذاكرتي|انس|انسى|امسح)(\s|$)/.test(t);
  const isTask = /^(مهمة|مهمه|ضيف مهمة|مهامي|المهام|تم|خلصت)(\s|$)/.test(t);
  const isReminder = /^(ذكرني|تذكيراتي|الغ تذكير|الغي تذكير)(\s|$)/.test(t);
  if (!isMemory && !isTask && !isReminder) return false;
  try {
    if (isReminder) {
      const list = await load('reminders', env, redis);
      if (/^تذكيراتي/.test(t)) await send(list.length ? '⏰ تذكيراتك:\n' + list.map((r, i) => `${i + 1}) ${ksaTime(r.at)} — ${r.text}`).join('\n') : 'ما عندك تذكيرات.');
      else if ((m = digits(t).match(/^الغي? تذكير\s+(\d+)/))) {
        const [gone] = list.splice(Number(m[1]) - 1, 1);
        if (gone) await save('reminders', list, env, redis);
        await send(gone ? `ألغيت: ${gone.text}` : 'ما لقيت هالرقم.');
      } else {
        const r = parseReminder(t);
        if (!r) await send('متى أذكرك؟ مثل: ذكرني بكرة 9 ص أتصل على المعقب');
        else {
          list.push({ ...r, chat });
          await save('reminders', list, env, redis);
          await send(`⏰ أبشر، أذكرك ${ksaTime(r.at)}: ${r.text}\n(ممكن يتأخر ربع ساعة)`);
        }
      }
    } else if (isTask) {
      const list = await load('tasks', env, redis);
      if ((m = t.match(/^(?:ضيف )?(?:مهمة|مهمه)\s+([\s\S]+)/))) {
        list.push({ text: m[1].trim() });
        await save('tasks', list, env, redis);
        await send(`✅ ضفتها. عندك ${list.length} مهمة.`);
      } else if ((m = digits(t).match(/^(?:تم|خلصت)\s+(\d+)/))) {
        const [done] = list.splice(Number(m[1]) - 1, 1);
        if (done) await save('tasks', list, env, redis);
        await send(done ? `كفو، شطبت: ${done.text}` : 'ما لقيت هالرقم.');
      } else await send(list.length ? '📋 مهامك:\n' + numbered(list) + '\n\nاكتب «تم 1» لما تخلصها.' : 'ما عندك مهام.');
    } else {
      const list = await load('memory', env, redis);
      if ((m = t.match(/^(?:احفظ|تذكر|سجل)\s+([\s\S]+)/))) {
        list.push({ text: m[1].trim() });
        await save('memory', list, env, redis);
        await send('🧠 حفظتها.');
      } else if ((m = digits(t).match(/^(?:انس|انسى|امسح)\s+(\d+)/))) {
        const [gone] = list.splice(Number(m[1]) - 1, 1);
        if (gone) await save('memory', list, env, redis);
        await send(gone ? `مسحت: ${gone.text}` : 'ما لقيت هالرقم.');
      } else await send(list.length ? '🧠 اللي أعرفه:\n' + numbered(list) : 'ما حفظت شي للحين. اكتب: احفظ ...');
    }
  } catch (e) { await send('التخزين ما اشتغل، جرّب بعد شوي.'); }
  return true;
}

// ينادى كل كم دقيقة: يرسل الأذكار بوقتها والتذكيرات المستحقة
async function tick({ sendTo, env, redis, owner, now = Date.now() }) {
  if (!owner) return 0;
  let sent = 0;
  const local = new Date(now + KSA), hour = local.getUTCHours(), day = local.toISOString().slice(0, 10);
  const slot = hour >= 7 && hour < 11 ? ['am', MORNING] : hour >= 18 && hour < 22 ? ['pm', EVENING] : null;
  if (slot) {
    const first = await redis([['SET', keyFor(env, `adhkar:${day}:${slot[0]}`), '1', 'EX', '172800', 'NX']]);
    if (first && first[0].result) { await sendTo(owner, slot[1]); sent++; }
  }
  const list = await load('reminders', env, redis);
  const due = list.filter(r => r.at <= now);
  if (due.length) {
    await save('reminders', list.filter(r => r.at > now), env, redis);
    for (const r of due) { await sendTo(r.chat || owner, `⏰ تذكير: ${r.text}`); sent++; }
  }
  return sent;
}

module.exports = { handle, tick, parseReminder, news, HELP, FEEDS };
