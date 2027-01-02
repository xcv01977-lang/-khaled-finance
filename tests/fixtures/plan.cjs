// خطة المستخدم ومراجعاتها — للاختبارات بس، ما تنشر للموقع (.vercelignore).
const C = require('../../mali9-core.js');
const { round2, sum, splitSettings, splitKey } = C;

  /* (ط) 26 أكتوبر بطلب المستخدم: ما يبي «هامش الأمان» — الـ300 تبقى فائض (مو محفظة ولا طوارئ) */
  function revI(s) {
    const H_ID = 'plan-2026-10-26h';
    if ((s.revisions || []).includes(H_ID)) {
      // كان معتمد: نشيل المحفظة، وعملياتها (لو فيه) تصير مصاريف متغيرة عشان ما تضيع من الحساب
      s.fixed = s.fixed.filter(x => x.id !== 'f-buffer');
      for (const e of s.entries) if (e.kind === 'fixed' && e.ref === 'f-buffer') { e.kind = 'variable'; e.ref = ''; e.note = e.note || 'هامش الأمان'; }
      for (const c of Object.keys(s.overrides || {})) { delete s.overrides[c]['f-buffer']; if (!Object.keys(s.overrides[c]).length) delete s.overrides[c]; }
    } else {
      // ما انعتمد: نفس التخفيض من الطوارئ، والفرق يبقى فائض
      const em = s.goals.find(g => g.id === 'g-emergency');
      if (em) {
        const take = c => (c === '2026-12' ? 200 : 300);
        em.schedule = (em.schedule || []).map(r => (r.cycle >= '2026-10' ? { cycle: r.cycle, amount: Math.max(0, round2(r.amount - take(r.cycle))) } : r));
        em.monthly = Math.max(0, round2((Number(em.monthly) || 0) - 300));
      }
      s.rejected = [...new Set([...(s.rejected || []), H_ID])];
    }
    const em = s.goals.find(g => g.id === 'g-emergency');
    if (em) em.note = 'من أبريل 1,280 شهريًا — والـ300 اللي كانت هامش أمان صارت فائض';
    if (s.settings.split && s.settings.split.map) delete s.settings.split.map['fixed:f-buffer'];
    return s;
  }
  /* (ي) 26 أكتوبر: جداول تابي وتمارا من صور التطبيقين (المدفوع لين اليوم مستبعد)
     تابي Bcare كان فيه قسط زايد في ديسمبر — الباقي دفعتين بس */
  function revJ(s) {
    const paid = id => sum(s.entries.filter(e => e.kind === 'debt' && e.ref === id && !e.legacy), e => e.amount);
    const set = (id, sched, note) => {
      const d = s.debts.find(x => x.id === id); if (!d) return;
      const rem = round2(sched.reduce((a, r) => a + r[1], 0));
      Object.assign(d, { schedule: sched.map(([cycle, amount]) => ({ cycle, amount })), monthly: sched[0][1], remaining: round2(rem + paid(id)), note });
    };
    set('dt193', [['2026-10', 194.80], ['2026-11', 194.82]], 'تابي Bcare — باقي دفعتين: 8 نوفمبر و8 ديسمبر');
    set('dtickets', [['2026-10', 282.51], ['2026-11', 282.51], ['2026-12', 282.51], ['2027-01', 282.49]], 'تابي المطار — باقي 4: من 2 نوفمبر لين 2 فبراير');
    set('dtamara152', [['2026-10', 158.47]], 'تمارا — آخر دفعة 13 نوفمبر');
    set('dtamara73', [['2026-10', 72.67], ['2026-11', 72.67]], 'تمارا — باقي دفعتين: 3 نوفمبر و3 ديسمبر');
    return s;
  }
  /* (ك) 26 أكتوبر بطلب المستخدم: المصروف اليومي للشخصي بس — البيت والعيال محافظ شهرية بدون مربع يومي */
  function revK(s) {
    for (const x of s.fixed) if (x.id !== s.settings.pinnedBudget && x.daily) x.daily = false;
    return s;
  }
  /* (ل) 27 أكتوبر بطلب المستخدم: ملابس العيد على راتبين (1,000 ديسمبر + 1,000 يناير) بدل دفعة وحدة.
     الطوارئ تاخذ الفرق: ديسمبر +1,000 ويناير −1,000 — نفس المجموع ونفس الفائض */
  function revL(s) {
    const sch = list => list.map(([cycle, amount]) => ({ cycle, amount }));
    const eid = s.goals.find(g => g.id === 'g-eid');
    if (eid) Object.assign(eid, { schedule: sch([['2026-12', 1000], ['2027-01', 1000]]), note: 'للعيال والزوجة — 1,000 من راتب ديسمبر و1,000 من يناير، يكتمل 19 شعبان' });
    const em = s.goals.find(g => g.id === 'g-emergency');
    if (em) {
      const at = c => (em.schedule.find(r => r.cycle === c) || {}).amount || 0;
      const put = (c, v) => { em.schedule = [...em.schedule.filter(r => r.cycle !== c), { cycle: c, amount: v }].sort((a, b) => a.cycle.localeCompare(b.cycle)); };
      put('2026-12', round2(at('2026-12') + 1000));
      put('2027-01', Math.max(0, round2(at('2027-01') - 1000)));
    }
    return s;
  }
  /* (ح) هامش الأمان: محفظة 300 شهريًا للطوارئ الصغيرة، تنخصم من تحويل الطوارئ.
     اللي ما ينصرف منها يروح لصندوق الفوائض. ديسمبر 200 بس لأن راتبه عليه العيد ورمضان. */
  function revH(s) {
    const BUF = 300, start = '2026-10';
    if (!s.fixed.some(x => x.id === 'f-buffer')) {
      s.fixed.push({ id: 'f-buffer', name: 'هامش الأمان', icon: '🛡️', amount: BUF, bank: '', flexible: false, wallet: true, startCycle: start, endCycle: '', note: 'للطوارئ الصغيرة غير المحسوبة — اللي ما ينصرف يروح لصندوق الفوائض' });
    }
    s.overrides['2026-12'] = Object.assign({}, s.overrides['2026-12'], { 'f-buffer': 200 });
    const em = s.goals.find(g => g.id === 'g-emergency');
    if (em) {
      const take = c => (s.overrides[c] && s.overrides[c]['f-buffer'] !== undefined ? Number(s.overrides[c]['f-buffer']) : BUF);
      em.schedule = (em.schedule || []).map(r => (r.cycle >= start ? { cycle: r.cycle, amount: Math.max(0, round2(r.amount - take(r.cycle))) } : r));
      em.monthly = Math.max(0, round2((Number(em.monthly) || 0) - BUF));
    }
    s.settings.split = splitSettings(s);
    s.settings.split.map = Object.assign({}, s.settings.split.map, { [splitKey('fixed', 'f-buffer')]: 'safety' });
    return s;
  }
C.setSeedPlan({"settings":{"name":"خالد","salaryDay":27,"planStart":"2026-09","cardMap":{"4800":"vision","8398":"snb","0679":"urpay"},"theme":"rajhi","skin13":true},"income":[{"id":"i-salary","name":"الراتب","amount":13378,"confirmed":true,"bank":"","startCycle":"2026-09","note":"كما ينزل في الصراف"},{"id":"i-citizen","name":"حساب المواطن","amount":400,"confirmed":true,"bank":"","startCycle":"2026-09","note":"يروح لمصروف العيال (400 من 900)"}],"fixed":[{"id":"f-house","name":"البيت","amount":1000,"bank":"urpay","flexible":false,"startCycle":"2026-09","endCycle":"","note":"","confirm":false},{"id":"f-kids","name":"العيال","amount":900,"bank":"vision","flexible":false,"startCycle":"2026-09","endCycle":"","note":"500 من الراتب + 400 من حساب المواطن","confirm":false},{"id":"f-wife","name":"الزوجة","amount":400,"bank":"rajhi","flexible":false,"startCycle":"2026-09","endCycle":"","note":"","confirm":false},{"id":"f-mobile","name":"جوالي","amount":650,"bank":"","flexible":false,"startCycle":"2026-09","endCycle":"","note":"الأساسي 264.5 + أقساط جوالين وساعة","confirm":false},{"id":"f-wife-mobile","name":"جوال الزوجة","amount":200,"bank":"stc","flexible":false,"startCycle":"2026-09","endCycle":"","note":"","confirm":false},{"id":"f-electric","name":"الكهرباء","amount":500,"bank":"jazira","flexible":false,"startCycle":"2026-09","endCycle":"","note":"","confirm":false},{"id":"f-water","name":"الماء / الوايت","amount":125,"bank":"jazira","flexible":false,"startCycle":"2026-09","endCycle":"","note":"","confirm":false},{"id":"f-uni","name":"الجامعة","amount":725,"bank":"sadad","flexible":false,"startCycle":"2026-09","endCycle":"2027-03","note":"باقي 6 دفعات (أكتوبر–مارس)","confirm":false},{"id":"f-personal","name":"مصروفي الشخصي والبنزين","amount":1800,"bank":"snb","flexible":true,"startCycle":"2026-09","endCycle":"","note":"","confirm":false},{"id":"f-charity","name":"الصدقة","amount":150,"bank":"ehsan","flexible":false,"startCycle":"2026-09","endCycle":"","note":"","confirm":false},{"id":"f-entertainment","name":"الترفيه","amount":500,"bank":"snb","flexible":false,"startCycle":"2026-09","endCycle":"","note":"","confirm":false}],"debts":[{"note":"المتبقي محدث 4 أكتوبر","id":"d1","name":"القرض الرئيسي","kind":"fixed","total":98000,"remaining":95278.75,"monthly":2887.24,"bank":"snb","startCycle":"2026-10","schedule":[]},{"note":"المتبقي محدث 4 أكتوبر","id":"d2","name":"القرض الثاني","kind":"fixed","total":5000,"remaining":4380,"monthly":97.36,"bank":"snb","startCycle":"2026-10","schedule":[]},{"note":"انسدد بالكامل — أكتوبر 2026","id":"d3","name":"القرض الثالث","kind":"fixed","total":2880,"remaining":0,"monthly":237,"bank":"emkan","startCycle":"2026-10","schedule":[],"endCycle":"2026-09"},{"note":"","id":"dt193","name":"تابي 195","kind":"temp","total":584.4,"remaining":584.4,"monthly":194.8,"bank":"tabby","startCycle":"2026-10","schedule":[{"cycle":"2026-10","amount":194.8},{"cycle":"2026-11","amount":194.8},{"cycle":"2026-12","amount":194.8}]},{"note":"","id":"dtickets","name":"تابي 283","kind":"temp","total":1130.04,"remaining":1130.04,"monthly":282.51,"bank":"tabby","startCycle":"2026-10","schedule":[{"cycle":"2026-10","amount":282.51},{"cycle":"2026-11","amount":282.51},{"cycle":"2026-12","amount":282.51},{"cycle":"2027-01","amount":282.51}]},{"note":"","id":"dtamara152","name":"تمارا 158","kind":"temp","total":158.48,"remaining":158.48,"monthly":158.48,"bank":"tamara","startCycle":"2026-10","schedule":[{"cycle":"2026-10","amount":158.48}]},{"note":"","id":"dtamara73","name":"تمارا 73","kind":"temp","total":145.34,"remaining":145.34,"monthly":72.67,"bank":"tamara","startCycle":"2026-10","schedule":[{"cycle":"2026-10","amount":72.67},{"cycle":"2026-11","amount":72.67}]},{"id":"d-maid","bank":"","startCycle":"2026-10","schedule":[{"cycle":"2026-10","amount":600}],"note":"أول شي يتسدد من راتب أكتوبر","name":"راتب الشغالة المتأخر","kind":"temp","monthly":600,"remaining":600,"total":600},{"id":"d4","name":"القرض الجديد","kind":"fixed","total":26820,"remaining":26820,"monthly":447,"bank":"","startCycle":"2026-10","endCycle":"","schedule":[],"note":"60 دفعة × 447 تبدأ مع راتب أكتوبر 2026"}],"goals":[{"note":"زيادة القسط (210) تنخصم من هنا — أول محطة 10,000 تقريبًا أبريل","emergency":true,"id":"g-emergency","name":"الطوارئ","icon":"🛟","target":23000,"saved":0,"monthly":1580,"startCycle":"2026-10","targetDate":"","active":true,"bank":"","schedule":[{"cycle":"2026-10","amount":290},{"cycle":"2026-11","amount":640},{"cycle":"2026-12","amount":190},{"cycle":"2027-01","amount":2490},{"cycle":"2027-02","amount":3390},{"cycle":"2027-03","amount":2640}]},{"note":"التكلفة 3,000 — 1,500 من راتب أكتوبر و1,500 من نوفمبر","emergency":false,"id":"g-majlis","name":"مجلس النساء","icon":"🛋️","target":3000,"saved":0,"monthly":0,"startCycle":"2026-10","targetDate":"","active":true,"bank":"bilad","schedule":[{"cycle":"2026-10","amount":1500},{"cycle":"2026-11","amount":1500}]},{"note":"المقاضي دفعة وحدة — يكتمل 19 شعبان وتشتري آخر شعبان","emergency":false,"id":"g-ramadan","name":"رمضان","icon":"🌙","target":2000,"saved":0,"monthly":0,"startCycle":"2026-10","targetDate":"2027-02-08","active":true,"bank":"","schedule":[{"cycle":"2026-11","amount":700},{"cycle":"2026-12","amount":700},{"cycle":"2027-01","amount":600}]},{"note":"تبدأ بعد رمضان","emergency":false,"id":"g-adha","name":"الأضحية","icon":"🐑","target":1500,"saved":0,"monthly":0,"startCycle":"2027-03","targetDate":"2027-05-16","active":true,"bank":"","schedule":[{"cycle":"2027-03","amount":750},{"cycle":"2027-04","amount":750}]},{"note":"يبدأ بعد ما تتعدى الطوارئ 10,000 — لتجربة الاستيراد","emergency":false,"id":"g-investment","name":"رأس مال المشروع","icon":"📈","target":3000,"saved":0,"monthly":1790,"startCycle":"2027-04","targetDate":"","active":true,"bank":"","schedule":[]},{"note":"مؤجل للمراجعة بعد عيد الأضحى","emergency":false,"id":"g-travel","name":"السفر","icon":"✈️","target":12000,"saved":0,"monthly":0,"startCycle":"","targetDate":"","active":false,"bank":"","schedule":[]},{"id":"g-eid","icon":"👗","saved":0,"bank":"","emergency":false,"note":"للعيال والزوجة — تنشرى قبل رمضان، تكتمل 18 رجب","startCycle":"2026-10","targetDate":"2027-02-08","active":true,"name":"ملابس العيد","target":2000,"monthly":0,"schedule":[{"cycle":"2026-12","amount":2000}]}],"overrides":{},"revisions":["plan-2026-10-04b","plan-2026-10-04c","plan-2026-10-04d","plan-2026-10-05e","plan-2026-10-05f","plan-2026-10-26g"]});
C.REVISIONS.push(['plan-2026-10-26i', revI], ['plan-2026-10-26j', revJ], ['plan-2026-10-26k', revK], ['plan-2026-10-27l', revL]);
C.PROPOSALS.push(['plan-2026-10-26h', '🛡️ هامش أمان 300 شهريًا', revH]);
