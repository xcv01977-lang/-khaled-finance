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
const GRAD = { slate: ['#3B3A40', '#232228'], good: ['#1FBF75', '#06704A'], warn: ['#FF9F1C', '#D9480F'], bad: ['#FF5A6E', '#B3123A'], dark: ['#1B201D', '#0B0D0C'] };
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

/* ── الشكل الأساسي: رقم ضخم باهت، فوقه كلمة ممدودة، وأعمدة، وسطر تحت الخط ── */
const CREAM = '#EDEBE4';
const SPEND_ART = { ratio: 4.075, png: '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' };
const ALLOW_ART = { ratio: 4.29, png: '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' };
const INK = new Color(CREAM), CORAL = new Color('#EC8B74'), STONE = new Color('#C4C2BD');
function headline(box, value, art, width, height, numSize, wordHeight) {
  const d = canvas(width, height);
  d.setTextAlignedCenter();
  d.setFont(Font.boldSystemFont(numSize));
  d.setTextColor(new Color(CREAM, 0.5));
  d.drawTextInRect(value, new Rect(0, -numSize * 0.1, width, numSize * 1.3));
  const h = Math.min(wordHeight, width * 0.96 / art.ratio), w = h * art.ratio;
  d.drawImageInRect(Image.fromData(Data.fromBase64String(art.png)), new Rect((width - w) / 2, height - h, w, h));
  const row = box.addStack();
  row.addSpacer();
  row.addImage(d.getImage()).imageSize = new Size(width, height);
  row.addSpacer();
}
function centered(box, str, size, color, bold) {
  const r = box.addStack();
  r.addSpacer();
  word(r, str, size, color, bold);
  r.addSpacer();
}
// أعمدة من اليمين: المحافظ، ثم الدفعة (المتأخرة أو الجاية) بلون مميز
function columns(box, v, width) {
  const list = v.d.wallets.slice(0, 3).map(x => ({ name: short(x.name), value: n0(x.left), hot: x.left < 0 }));
  const next = v.dues[0];
  if (v.lateCount) list.push({ name: 'متأخر', value: n0(v.lateTotal), hot: true });
  else if (next) list.push({ name: short(next.name), value: n0(next.amount), hot: next.when === 'اليوم' || next.when === 'بكرة' || next.when === 'مستحقة' });
  const row = box.addStack();
  row.addSpacer();
  for (let i = list.length - 1; i >= 0; i--) { // نضيف من اليسار
    const col = row.addStack();
    col.layoutVertically();
    col.size = new Size(width, 0);
    centered(col, list[i].name, 11, list[i].hot ? CORAL : STONE, true);
    centered(col, list[i].value, 15, list[i].hot ? CORAL : INK, true);
  }
  row.addSpacer();
}
function divider(box, width) {
  box.addSpacer(4);
  const r = box.addStack();
  r.addSpacer();
  const l = r.addStack();
  l.size = new Size(width, 1);
  l.backgroundColor = new Color('#EC8B74', 0.4);
  r.addSpacer();
  box.addSpacer(4);
}
const salaryText = v => 'باقي على الراتب ' + v.daysLeft + ' يوم' + (v.age ? ' · ' + v.age : '');
// الكلمة مرسومة بخط «أميري» (رخصة OFL) ومحفوظة صورة، لأن الآيفون ما فيه هذا الخط
const heroWord = v => (v.d.allow && v.d.allow.pinned ? SPEND_ART : ALLOW_ART);
function classic(w, v, family) {
  paint(w, 'slate');
  w.setPadding(10, 12, 10, 12);
  if (family === 'small') {
    headline(w, n0(v.allow), heroWord(v), 132, 80, 60, 40);
    divider(w, 120);
    const tip = v.tip;
    centered(w, v.lateCount ? v.lateCount + ' متأخرة · ' + n0(v.lateTotal) : tip ? tip.title + ' ' + tip.big : 'ما عليك شي قريب', 12, v.lateCount || tip ? CORAL : STONE, true);
    centered(w, 'الراتب بعد ' + v.daysLeft + ' يوم' + (v.age ? ' · ' + v.age : ''), 11, STONE);
    return;
  }
  const big = family === 'large';
  headline(w, n0(v.allow), heroWord(v), 300, big ? 124 : 68, big ? 100 : 56, big ? 76 : 46);
  if (big) w.addSpacer(8);
  columns(w, v, 60);
  divider(w, 300);
  centered(w, salaryText(v), 12, CORAL, true);
  if (big) {
    w.addSpacer(10);
    const rows = v.dues.slice(0, 3);
    for (const x of rows) { dueRow(w, x); w.addSpacer(4); }
    if (!rows.length) line(w, 'ما عليك شي ✓', 12, STONE);
    w.addSpacer();
    line(w, v.passed ? 'آخر تحديث ' + v.age : v.d.at ? 'محدث ' + v.d.at : '', 10, STONE);
  }
}

// المعامل في الصغير: 1 المسموح · 2 المحافظ · 3 الجاي (بدونه يختار الأهم) · وفي الوسط: دفعات
function build(j, family, param) {
  const w = new ListWidget();
  const lock = family.indexOf('accessory') === 0;
  if (!lock) { paint(w, 'dark'); w.setPadding(13, 13, 13, 13); }
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  if (!j || j.data.empty) { line(w, 'ما وصلت أرقام', 13, lock ? null : C.text, true); line(w, 'افتح مالي من أيقونته', 11, lock ? null : C.mut); return w; }
  const v = view(j), d = v.d, next = v.dues[0];
  if (v.stale) { line(w, 'نزل الراتب؟', 14, lock ? null : C.acc, true); line(w, 'افتح مالي من أيقونته', 11, lock ? null : C.mut); return w; }

  if (family === 'accessoryInline') { w.addText('مالي: اليوم ' + n0(v.allow) + ' · الراتب بعد ' + v.daysLeft + ' يوم' + (v.age ? ' · ' + v.age : '')); return w; }
  if (family === 'accessoryCircular') {
    w.backgroundImage = ringImage(v.ratio, Color.white(), new Color('#FFFFFF', 0.25), 120);
    word(w, n0(v.allow), 18, null, true).centerAlignText();
    word(w, v.lateCount ? '! متأخر' : v.age || 'اليوم', 9).centerAlignText();
    return w;
  }
  if (family === 'accessoryRectangular') {
    line(w, v.lateCount > 1 ? v.lateCount + ' متأخرة · ' + n0(v.lateTotal) : next ? next.name + ' ' + next.when + ' · ' + n0(next.amount) : v.label + ' ' + n0(v.allow), 13, null, true);
    line(w, d.wallets.slice(0, 2).map(x => short(x.name) + ' ' + n0(x.left)).join(' · ') || 'اليوم ' + n0(v.allow), 12);
    line(w, 'الراتب بعد ' + v.daysLeft + ' يوم' + (v.age ? ' · ' + v.age : ''), 11);
    return w;
  }

  // بدون معامل: الشكل الأساسي
  if (family === 'large' || (family === 'small' && !['1', '2', '3'].includes(param)) || (family === 'medium' && param !== 'دفعات' && param !== 'مربعات')) {
    classic(w, v, family);
    return w;
  }

  const foot = v.age || 'الراتب بعد ' + v.daysLeft + ' يوم';
  if (family === 'small') {
    const tip = v.tip;
    if (param === '2') {
      paint(w, 'slate');
      line(w, 'محافظك', 12, STONE, true);
      w.addSpacer();
      for (const x of d.wallets.slice(0, 3)) { line(w, short(x.name) + '  ' + n0(x.left), 20, x.left < 0 ? CORAL : INK, true); w.addSpacer(2); }
      if (!d.wallets.length) line(w, 'ما فيه محافظ', 13, STONE);
      w.addSpacer();
      line(w, v.age || 'الراتب بعد ' + v.daysLeft + ' يوم', 11, STONE);
    }
    else if (param === '3') { paint(w, next && next.late ? 'bad' : next ? 'warn' : 'good'); hero(w, next ? next.name : 'الجاي عليك', next ? next.when : '✓', (next ? n0(next.amount) + ' ر.س' : 'ما عليك شي') + (v.age ? ' · ' + v.age : ''), 34); }
    else { paint(w, d.cash < 0 ? 'bad' : 'good'); hero(w, v.label, n0(v.allow), foot, 52); }
    return w;
  }

  if (family === 'medium') {
    const h = w.addStack();
    h.centerAlignContent();
    word(h, v.age || 'الراتب بعد ' + v.daysLeft + ' يوم', 11, C.mut);
    h.addSpacer();
    word(h, v.label + ' ' + n0(v.allow), 16, TONE[v.level], true);
    w.addSpacer(8);
    if (param === 'دفعات') {
      v.dues.slice(0, 3).forEach(x => { dueRow(w, x); w.addSpacer(4); });
      if (!v.dues.length) line(w, 'ما عليك شي ✓', 12, C.mut);
    } else tiles(w, v, 70, 88);
    return w;
  }
}

const widget = build(await load(), config.widgetFamily || 'large', String(args.widgetParameter || '').trim());
if (config.runsInWidget || config.runsInAccessoryWidget) Script.setWidget(widget);
else await widget.presentLarge();
Script.complete();
