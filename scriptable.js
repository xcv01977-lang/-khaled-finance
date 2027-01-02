// Variables used by Scriptable. icon-color: deep-green; icon-glyph: wallet;
// ويدجت «مالي». لا تشارك هذا الكود: فيه مفتاح يعرض أرقامك.
const URL_ = '__URL__';
const KEY = '__KEY__';

const C = { bg: new Color('#0B0D0C'), top: new Color('#1B201D'), card: new Color('#1F2522'), track: new Color('#272D29'), text: new Color('#F2F5F1'), mut: new Color('#9AA59D'), acc: new Color('#C6F24E'), warn: new Color('#FFC95C'), bad: new Color('#FF8A80'), dim: new Color('#5C6B3A') };
const TONE = { good: C.acc, warn: C.warn, bad: C.bad };
const fm = FileManager.local();
const CACHE = fm.joinPath(fm.documentsDirectory(), 'mali-widget.json');

async function load() {
  try {
    const r = new Request(URL_);
    r.headers = { 'x-mali-key': KEY };
    r.timeoutInterval = 12;
    const j = await r.loadJSON();
    if (j && j.ok) { fm.writeString(CACHE, JSON.stringify(j)); return j; }
    if (j && (j.error === 'none' || j.error === 'bad_key')) { if (fm.fileExists(CACHE)) fm.remove(CACHE); return null; }
  } catch (e) { /* بدون نت: آخر أرقام محفوظة */ }
  return fm.fileExists(CACHE) ? JSON.parse(fm.readString(CACHE)) : null;
}

const pad = n => String(n).padStart(2, '0');
const isoOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
const n0 = v => (v < 0 ? '-' : '') + Math.round(Math.abs(v)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// الأرقام من آخر مرة فتحت فيها التطبيق؛ نعدّل «اليوم» و«متى» بدون ما تفتحه
function view(j) {
  const d = j.data, today = isoOf(new Date());
  const stale = !!d.salaryDay && today >= d.salaryDay;
  const passed = Math.max(0, daysBetween(d.day, today));
  const daysLeft = Math.max(0, d.daysLeft - passed);
  const pinned = !!(d.allow && d.allow.pinned);
  let allow = d.allow ? d.allow.left : 0;
  if (passed && d.allow) {
    allow = pinned ? d.allow.daily : Math.floor(Math.max(0, d.cash) / Math.max(1, daysLeft));
    if (pinned && d.allow.rest != null) allow = Math.min(allow, d.allow.rest);
  }
  const dues = d.dues.map(x => {
    const late = !!x.lateFrom && today >= x.lateFrom, n = daysBetween(today, x.due);
    const when = late ? 'متأخرة' : n < 0 ? 'مستحقة' : n === 0 ? 'اليوم' : n === 1 ? 'بكرة' : 'بعد ' + n + ' يوم';
    return { name: x.name, amount: x.amount, late, when };
  });
  const nowLate = dues.filter(x => x.late);
  const lateCount = Math.max(d.lateCount || 0, nowLate.length);
  const lateTotal = Math.max(d.lateTotal || 0, nowLate.reduce((a, x) => a + x.amount, 0));
  // الحلقة لليومية بس؛ بدونها ما نرسم قوس حول مبلغ
  const ratio = pinned && d.allow.daily ? allow / d.allow.daily : 0;
  // بعد منتصف الليل: «خلصت» تبقى، و«اليوم/بكرة» تنحسب من جديد
  const soon = dues.find(x => !x.late && (x.when === 'مستحقة' || x.when === 'اليوم' || x.when === 'بكرة'));
  const tip = !passed ? d.tip : d.tip && d.tip.level === 'bad' && d.tip.big === 'خلصت' ? d.tip
    : soon ? { level: 'warn', title: soon.name, big: soon.when, foot: n0(soon.amount) + ' ر.س' } : null;
  const level = lateCount || d.cash < 0 ? 'bad' : tip ? tip.level : 'good';
  const first = pinned ? String(d.allow.name).split(' ')[0] : '';
  const label = pinned ? (passed ? 'يومية ' : 'باقي ') + first : 'مسموح اليوم';
  const age = passed ? 'قبل ' + passed + ' يوم' : '';
  return { d, stale, passed, daysLeft, allow, dues, ratio, level, label, lateCount, lateTotal, age, tip };
}

/* ── أدوات الرسم ── */
// سطر محاذى لليمين
function line(box, text, size, color, bold) {
  const s = box.addStack();
  s.addSpacer();
  const t = s.addText(String(text));
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  if (color) t.textColor = color;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.5;
  return t;
}
function word(box, text, size, color, bold) {
  const t = box.addText(String(text));
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  if (color) t.textColor = color;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.6;
  return t;
}
function canvas(width, height) {
  const d = new DrawContext();
  d.size = new Size(width, height);
  d.opaque = false;
  d.respectScreenScale = true;
  return d;
}
function ringImage(ratio, color, track, size) {
  const d = canvas(size, size), c = size / 2, lw = size * 0.09, r = c - lw / 2;
  const arc = (to, col) => {
    const p = new Path(), steps = Math.max(2, Math.round(90 * to));
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI / 2 + 2 * Math.PI * to * i / steps, x = c + r * Math.cos(a), y = c + r * Math.sin(a);
      if (i) p.addLine(new Point(x, y)); else p.move(new Point(x, y));
    }
    d.addPath(p);
    d.setStrokeColor(col);
    d.setLineWidth(lw);
    d.strokePath();
  };
  arc(1, track);
  if (ratio > 0) arc(Math.min(1, ratio), color);
  return d.getImage();
}
function dueRow(box, x) {
  const s = box.addStack();
  s.backgroundColor = C.card;
  s.cornerRadius = 10;
  s.setPadding(5, 9, 5, 9);
  s.centerAlignContent();
  word(s, n0(x.amount), 13, x.late && !x.when ? C.bad : C.text, true);
  s.addSpacer();
  word(s, x.when, 11, x.late ? C.bad : C.warn);
  s.addSpacer(6);
  word(s, x.name, 12, C.text);
}
/* ── الشكل: لون كامل للصغير، ومربعات ملونة للوسط والكبير ── */
const GRAD = { good: ['#1FBF75', '#06704A'], warn: ['#FF9F1C', '#D9480F'], bad: ['#FF5A6E', '#B3123A'], dark: ['#1B201D', '#0B0D0C'] };
const WHITE = new Color('#FFFFFF'), SOFT = new Color('#FFFFFF', 0.82);
const TILES = [['#FFE1BF', '#7A3E00'], ['#CFF5DD', '#0B5A36'], ['#D9E2FF', '#1F2F8F'], ['#E9DDFF', '#4A1D96']];
function paint(box, key) {
  const g = new LinearGradient();
  g.colors = GRAD[key].map(c => new Color(c));
  g.locations = [0, 1];
  g.startPoint = new Point(0, 0);
  g.endPoint = new Point(1, 1);
  box.backgroundGradient = g;
}
const emoji = name => /بيت|منزل/.test(name) ? '🏠' : /عيال|أطفال|اطفال/.test(name) ? '👨‍👩‍👧' : /شخصي|بنزين/.test(name) ? '⛽' : /زوج/.test(name) ? '💐' : /ترفيه/.test(name) ? '🎮' : '👛';
const short = name => String(name).replace(/^مصروفي |^مصروف /, '').split(' ')[0];
// رقم ضخم بعنوان فوق وسطر تحت، بالأبيض على اللون
function hero(box, title, value, foot, size) {
  line(box, title, 12, SOFT, true);
  box.addSpacer();
  line(box, value, size, WHITE, true);
  box.addSpacer();
  line(box, foot, 11, SOFT);
}
function tile(box, i, icon, value, name, width, height) {
  const [bg, fg] = TILES[i % TILES.length], ink = new Color(fg);
  const t = box.addStack();
  t.layoutVertically();
  t.size = new Size(width, height);
  t.backgroundColor = new Color(bg);
  t.cornerRadius = 16;
  t.setPadding(7, 6, 7, 6);
  line(t, icon, 15, ink);
  t.addSpacer();
  line(t, value, 18, ink, true);
  line(t, name, 10, ink);
}
// المحافظ (لين ٣) ومعها مربع الدفعة: المتأخرات أولًا، وإلا الجاية
function tiles(box, v, width, height) {
  const list = v.d.wallets.slice(0, 3).map(x => ({ icon: emoji(x.name), value: n0(x.left), name: short(x.name) }));
  const next = v.dues[0];
  if (v.lateCount > 1) list.push({ icon: '⏰', value: n0(v.lateTotal), name: v.lateCount + ' متأخرة' });
  else if (next) list.push({ icon: '📅', value: n0(next.amount), name: short(next.name) + ' ' + next.when });
  const row = box.addStack();
  row.addSpacer();
  // من اليمين: نضيفها بالعكس
  for (let i = list.length - 1; i >= 0; i--) { tile(row, i, list[i].icon, list[i].value, list[i].name, width, height); if (i) row.addSpacer(6); }
  row.addSpacer();
}

// المعامل في الصغير: 1 المسموح · 2 معك · 3 الجاي (بدونه يختار الأهم) · وفي الوسط: دفعات
function build(j, family, param) {
  const w = new ListWidget();
  const lock = family.indexOf('accessory') === 0;
  if (!lock) { paint(w, 'dark'); w.setPadding(13, 13, 13, 13); }
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  if (!j || j.data.empty) { line(w, 'ما وصلت أرقام', 13, lock ? null : C.text, true); line(w, 'افتح مالي من أيقونته', 11, lock ? null : C.mut); return w; }
  const v = view(j), d = v.d, next = v.dues[0];
  if (v.stale) { line(w, 'نزل الراتب؟', 14, lock ? null : C.acc, true); line(w, 'افتح مالي من أيقونته', 11, lock ? null : C.mut); return w; }

  if (family === 'accessoryInline') { w.addText('مالي: اليوم ' + n0(v.allow) + ' · معك ' + n0(d.cash) + (v.age ? ' · ' + v.age : '')); return w; }
  if (family === 'accessoryCircular') {
    w.backgroundImage = ringImage(v.ratio, Color.white(), new Color('#FFFFFF', 0.25), 120);
    word(w, n0(v.allow), 18, null, true).centerAlignText();
    word(w, v.lateCount ? '! متأخر' : v.age || 'اليوم', 9).centerAlignText();
    return w;
  }
  if (family === 'accessoryRectangular') {
    line(w, v.lateCount > 1 ? v.lateCount + ' متأخرة · ' + n0(v.lateTotal) : next ? next.name + ' ' + next.when + ' · ' + n0(next.amount) : v.label + ' ' + n0(v.allow), 13, null, true);
    line(w, 'اليوم ' + n0(v.allow) + ' · معك ' + n0(d.cash), 12);
    line(w, 'الراتب بعد ' + v.daysLeft + ' يوم' + (v.age ? ' · ' + v.age : ''), 11);
    return w;
  }

  const foot = 'معك ' + n0(d.cash) + ' · ' + (v.age || v.daysLeft + ' يوم');
  if (family === 'small') {
    const tip = v.tip, cashTone = d.cash < 0 ? 'bad' : 'good';
    if (param === '2') { paint(w, cashTone); hero(w, 'معك لين الراتب', n0(d.cash), v.age || 'باقي ' + v.daysLeft + ' يوم', 38); }
    else if (param === '3') { paint(w, next && next.late ? 'bad' : next ? 'warn' : 'good'); hero(w, next ? next.name : 'الجاي عليك', next ? next.when : '✓', (next ? n0(next.amount) + ' ر.س' : 'ما عليك شي') + (v.age ? ' · ' + v.age : ''), 34); }
    else if (param !== '1' && v.lateCount) { paint(w, 'bad'); hero(w, 'متأخر عليك · ' + v.lateCount, n0(v.lateTotal), 'اليوم ' + n0(v.allow) + ' · معك ' + n0(d.cash), 40); }
    else if (param !== '1' && tip) { paint(w, tip.level === 'bad' ? 'bad' : 'warn'); hero(w, tip.title, tip.big, tip.foot, 38); }
    else { paint(w, d.cash < 0 ? 'bad' : 'good'); hero(w, v.label, n0(v.allow), foot, 52); }
    return w;
  }

  if (family === 'medium') {
    const h = w.addStack();
    h.centerAlignContent();
    word(h, 'معك ' + n0(d.cash) + ' · ' + (v.age || v.daysLeft + ' يوم'), 11, C.mut);
    h.addSpacer();
    word(h, v.label + ' ' + n0(v.allow), 16, TONE[v.level], true);
    w.addSpacer(8);
    if (param === 'دفعات') {
      v.dues.slice(0, 3).forEach(x => { dueRow(w, x); w.addSpacer(4); });
      if (!v.dues.length) line(w, 'ما عليك شي ✓', 12, C.mut);
    } else tiles(w, v, 70, 88);
    return w;
  }

  // الكبير: بطاقة ملونة، ثم المربعات، ثم الدفعات
  const card = w.addStack();
  card.layoutVertically();
  card.size = new Size(310, 118);
  card.cornerRadius = 20;
  card.setPadding(10, 14, 10, 14);
  paint(card, v.level);
  line(card, v.label + (v.level === 'good' ? ' ✓' : ''), 12, SOFT, true);
  line(card, n0(v.allow), 50, WHITE, true);
  line(card, 'معك ' + n0(d.cash) + ' · الراتب بعد ' + v.daysLeft + ' يوم', 11, SOFT);
  w.addSpacer(8);
  tiles(w, v, 72, 88);
  w.addSpacer(8);
  const rows = v.dues.slice(0, 2);
  for (const x of rows) { dueRow(w, x); w.addSpacer(4); }
  if (!rows.length) line(w, 'ما عليك شي ✓', 12, C.mut);
  w.addSpacer();
  line(w, v.passed ? 'آخر تحديث ' + v.age : d.at ? 'محدث ' + d.at : '', 10, C.mut);
  return w;
}

const widget = build(await load(), config.widgetFamily || 'large', String(args.widgetParameter || '').trim());
if (config.runsInWidget || config.runsInAccessoryWidget) Script.setWidget(widget);
else await widget.presentLarge();
Script.complete();
