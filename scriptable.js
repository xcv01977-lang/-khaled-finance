// Variables used by Scriptable. icon-color: deep-green; icon-glyph: wallet;
// ويدجت «مالي». لا تشارك هذا الكود: فيه مفتاح يعرض أرقامك.
const URL_ = '__URL__';
const KEY = '__KEY__';

const C = { bg: new Color('#0B0D0C'), card: new Color('#272D29'), text: new Color('#F2F5F1'), mut: new Color('#9AA59D'), acc: new Color('#C6F24E'), bad: new Color('#FF8A80') };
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
  let allow = d.allow ? d.allow.left : 0;
  if (passed && d.allow) allow = d.allow.pinned ? d.allow.daily : Math.floor(Math.max(0, d.cash) / Math.max(1, daysLeft));
  const when = due => { const n = daysBetween(today, due); return n < 0 ? 'متأخرة' : n === 0 ? 'اليوم' : n === 1 ? 'بكرة' : 'بعد ' + n + ' يوم'; };
  const dues = d.dues.map(x => ({ name: x.name, amount: x.amount, when: when(x.due), late: x.due < today }));
  return { d, stale, passed, daysLeft, allow, dues, label: d.allow && d.allow.pinned ? 'باقي لك اليوم' : 'مسموح اليوم' };
}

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
// صف: الاسم يمين والرقم يسار
function row(box, name, value, color) {
  const s = box.addStack();
  s.centerAlignContent();
  const v = s.addText(String(value));
  v.font = Font.boldSystemFont(14);
  v.textColor = color || C.text;
  s.addSpacer();
  const n = s.addText(String(name));
  n.font = Font.systemFont(13);
  n.textColor = C.mut;
  n.lineLimit = 1;
}
function bar(box, ratio, width) {
  const s = box.addStack();
  s.size = new Size(width, 5);
  s.backgroundColor = C.card;
  s.cornerRadius = 3;
  s.addSpacer();
  const f = s.addStack();
  f.size = new Size(Math.max(1, Math.round(width * Math.min(1, Math.max(0, ratio)))), 5);
  f.backgroundColor = C.acc;
  f.cornerRadius = 3;
}
function wallets(w, v, max) {
  for (const x of v.d.wallets.slice(0, max)) {
    row(w, x.name, n0(x.left), x.left <= 0 ? C.bad : C.text);
    bar(w, x.planned ? x.left / x.planned : 0, 290);
    w.addSpacer(4);
  }
  if (!v.d.wallets.length) line(w, 'ما عندك محافظ', 13, C.mut);
}
function dues(w, v, max) {
  for (const x of v.dues.slice(0, max)) row(w, x.name + ' · ' + x.when, n0(x.amount), x.late ? C.bad : C.text);
  if (!v.dues.length) line(w, 'ما عليك شي ✓', 13, C.mut);
}
function big(w, title, value, foot, color) {
  line(w, title, 12, C.mut);
  line(w, value, 40, color || C.acc, true);
  line(w, foot, 11, C.mut);
}

// المعامل: 1 المسموح · 2 معك · 3 الجاي · محافظ · دفعات
function build(j, family, param) {
  const w = new ListWidget();
  const lock = family.indexOf('accessory') === 0;
  if (!lock) { w.backgroundColor = C.bg; w.setPadding(14, 14, 14, 14); }
  w.url = URL_.replace('/api/widget', '/');
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  if (!j) { line(w, 'افتح مالي وفعّل الويدجت', 12, lock ? null : C.text); return w; }
  const v = view(j), d = v.d, next = v.dues[0];
  if (v.stale) { line(w, 'نزل الراتب؟', 13, lock ? null : C.acc, true); line(w, 'افتح مالي للتحديث', 11, lock ? null : C.mut); return w; }
  if (family === 'accessoryInline') { w.addText('مالي: اليوم ' + n0(v.allow) + ' · معك ' + n0(d.cash)); return w; }
  if (family === 'accessoryCircular') { line(w, n0(v.allow), 20, null, true); line(w, 'اليوم', 10); return w; }
  if (family === 'accessoryRectangular') {
    line(w, v.label + ' ' + n0(v.allow), 14, null, true);
    line(w, 'معك ' + n0(d.cash) + ' · ' + v.daysLeft + ' يوم', 12);
    if (next) line(w, next.name + ' ' + n0(next.amount) + ' ' + next.when, 12);
    return w;
  }
  if (family === 'small') {
    if (param === '2') big(w, 'معك لين الراتب', n0(d.cash), 'باقي ' + v.daysLeft + ' يوم', d.cash < 0 ? C.bad : C.acc);
    else if (param === '3') big(w, 'الجاي عليك', next ? n0(next.amount) : '✓', next ? next.name + ' · ' + next.when : 'ما عليك شي', next && next.late ? C.bad : C.acc);
    else big(w, v.label, n0(v.allow), 'معك ' + n0(d.cash) + ' · ' + v.daysLeft + ' يوم');
    return w;
  }
  row(w, 'مالي · ' + v.label + ' ' + n0(v.allow), 'معك ' + n0(d.cash), C.acc);
  w.addSpacer(8);
  if (family === 'medium') { if (param === 'دفعات') dues(w, v, 4); else wallets(w, v, 3); return w; }
  wallets(w, v, 4);
  w.addSpacer(6);
  line(w, 'الجاي عليك' + (d.dueCount ? ' · ' + d.dueCount + ' بمجموع ' + n0(d.dueTotal) : ''), 12, C.mut);
  w.addSpacer(4);
  dues(w, v, 4);
  w.addSpacer();
  line(w, v.passed ? 'آخر فتح للتطبيق قبل ' + v.passed + ' يوم' : 'محدث اليوم', 10, C.mut);
  return w;
}

const widget = build(await load(), config.widgetFamily || 'large', String(args.widgetParameter || '').trim());
if (config.runsInWidget || config.runsInAccessoryWidget) Script.setWidget(widget);
else await widget.presentLarge();
Script.complete();
