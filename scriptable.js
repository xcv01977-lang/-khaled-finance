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
function barImage(ratio, color, width) {
  const d = canvas(width, 6);
  const fill = (x, w, col) => { const p = new Path(); p.addRoundedRect(new Rect(x, 0, w, 6), 3, 3); d.addPath(p); d.setFillColor(col); d.fillPath(); };
  fill(0, width, C.track);
  const f = Math.round(width * Math.min(1, Math.max(0, ratio)));
  if (f > 0) fill(width - f, Math.max(6, f), color);
  return d.getImage();
}
// صرف آخر ٧ أيام: اليوم على اليسار، والخط = المسموح
function weekImage(week, limit, today) {
  const W = 300, H = 56, base = 42, bw = 34, gap = (W - bw * 7) / 6;
  const d = canvas(W, H), names = ['أحد', 'إثنين', 'ثلاثا', 'أربعا', 'خميس', 'جمعة', 'سبت'];
  const max = Math.max(limit * 1.6, ...week, 1);
  d.setTextAlignedCenter();
  d.setFont(Font.systemFont(9));
  d.setTextColor(C.mut);
  week.forEach((v, i) => {
    const x = W - bw - i * (bw + gap), h = Math.max(3, Math.round(v / max * base));
    const p = new Path(); p.addRoundedRect(new Rect(x, base - h, bw, h), 3, 3); d.addPath(p);
    d.setFillColor(limit && v > limit ? C.bad : i === 6 ? C.acc : C.dim); d.fillPath();
    const day = new Date(today + 'T12:00:00'); day.setDate(day.getDate() - (6 - i));
    d.drawTextInRect(i === 6 ? 'اليوم' : names[day.getDay()], new Rect(x - 3, base + 2, bw + 6, 12));
  });
  if (limit) {
    const y = base - Math.round(limit / max * base);
    for (let x = 0; x < W; x += 8) { const p = new Path(); p.addRect(new Rect(x, y, 4, 1)); d.addPath(p); d.setFillColor(C.mut); d.fillPath(); }
  }
  return d.getImage();
}
function ring(box, v, size, num, label, color) {
  const s = box.addStack();
  s.size = new Size(size, size);
  s.backgroundImage = ringImage(v.ratio, color, C.track, size * 2);
  s.layoutVertically();
  s.addSpacer();
  for (const [text, font, col] of [[num, size * 0.28, color], [label, size * 0.1, C.mut]]) {
    const r = s.addStack();
    r.size = new Size(size, 0);
    r.addSpacer();
    word(r, text, font, col, col === color);
    r.addSpacer();
  }
  s.addSpacer();
}
const STATE = { good: '● ماشي صح', warn: '● انتبه', bad: '● تحتاج تتصرف' };
function header(box, v, note) {
  const s = box.addStack();
  s.centerAlignContent();
  word(s, note, 10, C.mut);
  s.addSpacer(6);
  s.addSpacer();
  word(s, STATE[v.level], 11, TONE[v.level], true);
}
function figure(box, title, value, color) {
  const s = box.addStack();
  s.layoutVertically();
  line(s, title, 10, C.mut);
  line(s, value, 19, color || C.text, true);
}
function walletRow(box, x, width) {
  const ratio = x.planned ? x.left / x.planned : 0, color = x.left <= 0 ? C.bad : ratio < 0.3 ? C.warn : C.acc;
  const s = box.addStack();
  s.centerAlignContent();
  word(s, n0(x.left), 12, color === C.acc ? C.text : color, true);
  s.addSpacer();
  const img = s.addImage(barImage(ratio, color, width));
  img.imageSize = new Size(width, 6);
  s.addSpacer(8);
  word(s, x.name, 12, C.text);
}
const lateRow = v => ({ name: v.lateCount + ' متأخرة', amount: v.lateTotal, when: '', late: true });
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
function big(w, title, value, foot, color) {
  line(w, title, 12, C.text);
  w.addSpacer();
  line(w, value, 38, color, true);
  w.addSpacer();
  line(w, foot, 11, C.mut);
}

// المعامل في الصغير: 1 المسموح · 2 معك · 3 الجاي (بدونه يختار الأهم) · وفي الوسط: محافظ أو دفعات
function build(j, family, param) {
  const w = new ListWidget();
  const lock = family.indexOf('accessory') === 0;
  if (!lock) {
    const g = new LinearGradient();
    g.colors = [C.top, C.bg];
    g.locations = [0, 1];
    w.backgroundGradient = g;
    w.setPadding(13, 13, 13, 13);
  }
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  if (!j || j.data.empty) { line(w, 'ما وصلت أرقام', 13, lock ? null : C.text, true); line(w, 'افتح مالي من أيقونته', 11, lock ? null : C.mut); return w; }
  const v = view(j), d = v.d, next = v.dues[0];
  if (v.stale) { line(w, 'نزل الراتب؟', 14, lock ? null : C.acc, true); line(w, 'افتح مالي من أيقونته', 11, lock ? null : C.mut); return w; }
  const tone = d.cash < 0 ? C.bad : C.acc;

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
  if (family === 'small') {
    const tip = v.tip, foot = v.age || 'باقي ' + v.daysLeft + ' يوم';
    if (param === '2') big(w, 'معك لين الراتب', n0(d.cash), foot, tone);
    else if (param === '3') big(w, next ? next.name : 'الجاي عليك', next ? next.when : '✓', (next ? n0(next.amount) + ' ر.س' : 'ما عليك شي') + (v.age ? ' · ' + v.age : ''), next && next.late ? C.bad : C.acc);
    else if (param !== '1' && v.lateCount) {
      line(w, '● ' + v.lateCount + ' متأخرة · ' + n0(v.lateTotal), 11, C.bad, true);
      w.addSpacer();
      big(w, 'معك لين الراتب', n0(d.cash), 'اليوم ' + n0(v.allow) + ' · ' + foot, tone);
    } else if (param !== '1' && tip) { header(w, v, ''); w.addSpacer(4); big(w, tip.title, tip.big, tip.foot, TONE[tip.level]); }
    else {
      header(w, v, v.age);
      w.addSpacer();
      const s = w.addStack(); s.addSpacer(); ring(s, v, 100, n0(v.allow), v.label, C.acc); s.addSpacer();
      w.addSpacer();
    }
    return w;
  }
  if (family === 'medium') {
    const s = w.addStack();
    s.centerAlignContent();
    const side = s.addStack();
    side.layoutVertically();
    header(side, v, v.age || 'الراتب بعد ' + v.daysLeft + ' يوم');
    side.addSpacer(7);
    if (param === 'محافظ' && d.wallets.length) d.wallets.slice(0, 3).forEach(x => { walletRow(side, x, 55); side.addSpacer(5); });
    else if (param === 'دفعات') v.dues.slice(0, 3).forEach(x => { dueRow(side, x); side.addSpacer(4); });
    else {
      const k = side.addStack();
      figure(k, d.surplus < 0 ? 'عجز' : 'منها فائض', n0(Math.abs(d.surplus)), d.surplus < 0 ? C.bad : C.acc);
      k.addSpacer(10);
      figure(k, 'معك', n0(d.cash), d.cash < 0 ? C.bad : C.text);
      side.addSpacer(7);
      if (v.lateCount > 1) dueRow(side, lateRow(v)); else if (next) dueRow(side, next); else line(side, 'ما عليك شي ✓', 12, C.mut);
    }
    s.addSpacer(12);
    ring(s, v, 112, n0(v.allow), v.label, C.acc);
    return w;
  }

  header(w, v, 'الراتب بعد ' + v.daysLeft + ' يوم' + (v.passed ? ' · قبل ' + v.passed + ' يوم' : d.at ? ' · محدث ' + d.at : ''));
  w.addSpacer(8);
  const top = w.addStack();
  top.centerAlignContent();
  figure(top, d.surplus < 0 ? 'عجز' : 'منها فائض', n0(Math.abs(d.surplus)), d.surplus < 0 ? C.bad : C.acc);
  top.addSpacer(8);
  figure(top, 'معك لين الراتب', n0(d.cash), d.cash < 0 ? C.bad : C.text);
  top.addSpacer(12);
  ring(top, v, 84, n0(v.allow), v.label, C.acc);
  w.addSpacer(6);
  // الرسم للأيام اللي انفتح فيها التطبيق بس
  if (!v.passed && d.week && d.week.some(x => x > 0)) {
    line(w, 'صرف آخر ٧ أيام · الخط = المسموح', 10, C.mut);
    w.addSpacer(3);
    const s = w.addStack(); s.addSpacer();
    const img = s.addImage(weekImage(d.week, d.weekLimit, d.day));
    img.imageSize = new Size(236, 44);
    s.addSpacer();
    w.addSpacer(6);
  }
  for (const x of d.wallets.slice(0, 3)) { walletRow(w, x, 130); w.addSpacer(4); }
  w.addSpacer(3);
  if (v.lateCount > 1) { dueRow(w, lateRow(v)); w.addSpacer(4); }
  const shown = v.dues.slice(0, v.lateCount > 1 ? 1 : 2);
  for (const x of shown) { dueRow(w, x); w.addSpacer(4); }
  if (!shown.length) line(w, 'ما عليك شي ✓', 12, C.mut);
  w.addSpacer();
  return w;
}

const widget = build(await load(), config.widgetFamily || 'large', String(args.widgetParameter || '').trim());
if (config.runsInWidget || config.runsInAccessoryWidget) Script.setWidget(widget);
else await widget.presentLarge();
Script.complete();
