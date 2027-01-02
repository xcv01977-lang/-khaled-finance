// أرقام ويدجت الشاشة (Scriptable). ملخص صغير بدون تشفير، تحت بصمة مفتاح خاص بالويدجت
// (غير مفتاح النسخ، فلو انكشف ما يفتح النسخة ولا الرسائل).
// POST {data} يحفظ · GET يقرأ · DELETE يمسح. المفتاح في الترويسة x-mali-key.
const { findCreds, makeRedis, fingerprint } = require('./_push');

const TTL = 60 * 60 * 24 * 45;   // بدون تحديث ٤٥ يوم تنمسح
const num = v => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : 0);
const str = v => String(v == null ? '' : v).slice(0, 40);
const iso = v => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : '');
const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []).map(x => x || {});

// ما ينحفظ إلا الحقول المعروفة
const clean = d => ({
  empty: !!d.empty, at: /^\d\d:\d\d$/.test(String(d.at)) ? String(d.at) : '',
  tip: d.tip ? { level: d.tip.level === 'bad' ? 'bad' : 'warn', title: str(d.tip.title), big: str(d.tip.big), foot: str(d.tip.foot) } : null,
  week: (Array.isArray(d.week) ? d.week.slice(0, 7) : []).map(num), weekLimit: num(d.weekLimit),
  day: iso(d.day), salaryDay: iso(d.salaryDay), daysLeft: num(d.daysLeft), cash: num(d.cash), surplus: num(d.surplus),
  allow: d.allow ? { left: num(d.allow.left), daily: num(d.allow.daily), rest: d.allow.rest == null ? null : num(d.allow.rest), pinned: !!d.allow.pinned, name: str(d.allow.name) } : null,
  wallets: list(d.wallets, 6).map(w => ({ name: str(w.name), left: num(w.left), planned: num(w.planned) })),
  dues: list(d.dues, 6).map(x => ({ name: str(x.name), amount: num(x.amount), due: iso(x.due), lateFrom: iso(x.lateFrom) })),
  lateCount: num(d.lateCount), lateTotal: num(d.lateTotal),
  dueCount: num(d.dueCount), dueTotal: num(d.dueTotal)
});

module.exports = async (req, res, deps = {}) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const send = (code, obj) => { res.statusCode = code; res.end(JSON.stringify(obj)); };
  const creds = deps.creds || findCreds(process.env);
  if (!creds.url || !creds.token) return send(503, { ok: false, error: 'not_configured', message: 'التخزين السحابي غير مربوط بالمشروع' });
  const redis = deps.redis || makeRedis(creds);
  const key = String(req.headers['x-mali-key'] || '').trim();
  if (!/^[A-Za-z0-9_-]{24,64}$/.test(key)) return send(401, { ok: false, error: 'bad_key' });
  const id = 'mali:wg:' + fingerprint(key);
  try {
    if (req.method === 'POST') {
      let body = req.body;
      if (body === undefined) body = await new Promise(resolve => {
        let t = '';
        req.on('data', c => { t += c; if (t.length > 8000) req.destroy(); });
        req.on('end', () => resolve(t));
        req.on('error', () => resolve(''));
      });
      if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
      if (!body || !body.data || !iso(body.data.day)) return send(400, { ok: false, error: 'empty' });
      const rec = { at: new Date().toISOString(), data: clean(body.data) };
      await redis([['SET', id, JSON.stringify(rec), 'EX', TTL]]);
      return send(200, { ok: true, at: rec.at });
    }
    if (req.method === 'GET') {
      const out = await redis([['GET', id]]);
      const raw = out[0] && out[0].result;
      if (!raw) return send(404, { ok: false, error: 'none' });
      return send(200, Object.assign({ ok: true }, JSON.parse(raw)));
    }
    if (req.method === 'DELETE') { await redis([['DEL', id]]); return send(200, { ok: true }); }
    res.setHeader('Allow', 'GET, POST, DELETE');
    return send(405, { ok: false, error: 'method' });
  } catch (e) {
    return send(502, { ok: false, error: 'storage' });
  }
};
