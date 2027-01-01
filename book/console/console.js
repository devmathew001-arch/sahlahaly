/* Sahlahaly booking console — the owner side.
   Signs the owner in with the same Google account the old booking app uses
   (Supabase Auth on the booking project) and talks to the database only through
   the locked book_console_* functions. Nothing here reads a table directly. */

const REST = 'https://jnyyjbezwmmliosktxsa.supabase.co/rest/v1/rpc';
const AUTH = 'https://jnyyjbezwmmliosktxsa.supabase.co/auth/v1';
const KEY = 'sb_publishable_CmWy0qDoU250H_OjFwJJjw_uMQDqF6J';
const SKEY = 'bk_console_session';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CUR_AR = { EGP: 'ج.م', SAR: 'ر.س', AED: 'د.إ', USD: 'دولار', KWD: 'د.ك', QAR: 'ر.ق' };
const money = (n, cur) => new Intl.NumberFormat('ar-EG-u-nu-latn', { maximumFractionDigits: 2 }).format(Number(n || 0)) + '\u00A0' + (CUR_AR[cur] || cur || 'ج.م');
const AR_DAYS = ['الأحد', 'الاتنين', 'التلاتا', 'الأربعا', 'الخميس', 'الجمعة', 'السبت'];
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const STATUS_AR = { pending: 'مستني تأكيد', confirmed: 'مؤكد', completed: 'خلص', cancelled: 'ملغي', no_show: 'ماحضرش', rejected: 'مرفوض' };
const METHOD_AR = { cash: 'كاش', card: 'كارد', bank_transfer: 'تحويل بنكي', online: 'أونلاين', other: 'أخرى' };
const PAY_AR = { unpaid: 'متدفعش', partial: 'مدفوع جزء', paid: 'مدفوع', refunded: 'مرتجع' };
const KIND_AR = { instapay: 'إنستاباي', wallet: 'محفظة موبايل', fawry: 'فوري', bank_transfer: 'تحويل بنكي', cash: 'كاش عند الحضور', other: 'طريقة تانية', payment_link: 'لينك دفع' };

const state = { token: null, me: null, slug: '', boot: null, route: 'overview', cache: {} };

/* ---------- session ---------- */

function readSession() {
  try { return JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch { return null; }
}
function saveSession(s) { localStorage.setItem(SKEY, JSON.stringify(s)); }

async function absorbRedirect() {
  const h = location.hash || '';
  if (!h.includes('access_token=')) return;
  const p = new URLSearchParams(h.slice(1));
  const access = p.get('access_token');
  if (!access) return;
  saveSession({ access, refresh: p.get('refresh_token') || '', at: Date.now() });
  history.replaceState(null, '', location.pathname + location.search + '#/overview');
}

async function refreshIfNeeded() {
  const s = readSession();
  if (!s) return null;
  const age = (Date.now() - (s.at || 0)) / 1000;
  if (age < 3000) return s.access;
  if (!s.refresh) return s.access;
  try {
    const r = await fetch(`${AUTH}/token?grant_type=refresh_token`, {
      method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: s.refresh })
    });
    if (!r.ok) return s.access;
    const j = await r.json();
    saveSession({ access: j.access_token, refresh: j.refresh_token || s.refresh, at: Date.now() });
    return j.access_token;
  } catch { return s.access; }
}

async function api(fn, body) {
  const token = await refreshIfNeeded();
  if (!token) throw new Error('auth');
  const r = await fetch(`${REST}/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  if (r.status === 401 || r.status === 403) {
    const t = await r.text();
    if (t.includes('28000') || t.includes('JWT')) { localStorage.removeItem(SKEY); throw new Error('auth'); }
    throw new Error('forbidden');
  }
  if (!r.ok) throw new Error('api ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json();
}

/* ---------- shell ---------- */

const TITLES = {
  overview: 'نظرة عامة', bookings: 'الحجوزات', payments: 'المدفوعات', services: 'الخدمات',
  analytics: 'التحليلات', subscription: 'الاشتراك', settings: 'الإعدادات', invoice: 'الفاتورة'
};

function setRoute() {
  const h = (location.hash || '#/overview').replace(/^#\/?/, '');
  const [name, arg] = h.split('/');
  state.route = TITLES[name] ? name : 'overview';
  state.arg = arg || '';
  document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.r === state.route));
  $('page-title').textContent = TITLES[state.route];
  render();
}

function badges() {
  const b = (state.boot && state.boot.badges) || {};
  const set = (id, n) => { const e = $(id); if (!e) return; e.hidden = !n; e.textContent = n > 99 ? '99+' : n; };
  set('badge-bookings', b.pending || 0);
  set('badge-payments', b.proofs || 0);
}

async function boot() {
  await absorbRedirect();
  const s = readSession();
  if (!s) { $('login').hidden = false; $('app').hidden = true; return; }
  try {
    const me = await api('book_console_me', {});
    if (!me.ok) { localStorage.removeItem(SKEY); location.reload(); return; }
    state.me = me;
    const qb = new URLSearchParams(location.search).get('b');
    const list = me.businesses || [];
    if (!list.length) { showNoBusiness(); return; }
    const pick = qb || localStorage.getItem('bk_slug') || list[0].slug;
    state.slug = list.find((b) => b.slug === pick) ? pick : list[0].slug;
    localStorage.setItem('bk_slug', state.slug);
    $('login').hidden = true; $('app').hidden = false;
    $('who').textContent = me.user.name + ' · ' + me.user.email;
    $('public-link').href = '/book/' + encodeURIComponent(state.slug);
    await loadBoot();
    setRoute();
  } catch (e) {
    if (String(e.message) === 'auth') { localStorage.removeItem(SKEY); $('login').hidden = false; $('app').hidden = true; return; }
    $('view').innerHTML = `<div class="card"><p class="err">مشكلة في التحميل: ${esc(e.message)}</p></div>`;
  }
}

function showNoBusiness() {
  $('app').hidden = true; $('login').hidden = false;
  $('login').innerHTML = `<div class="login-card"><h1>مفيش بيزنس على الحساب ده</h1>
    <p>الإيميل ${esc((state.me && state.me.user.email) || '')} مش مربوط ببيزنس في نظام الحجوزات.
    كلّم سهلهالي عشان يضيفك.</p></div>`;
}

async function loadBoot() {
  state.boot = await api('book_console_boot', { p_slug: state.slug });
  $('biz-name').textContent = state.boot.business.name;
  $('page-sub').textContent = `${state.boot.business.name} · ${new Date().toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' })}`;
  badges();
}

const cur = () => (state.boot && state.boot.business.currency) || 'EGP';
const tz = () => (state.boot && state.boot.business.timezone) || 'Africa/Cairo';

function fmtDate(iso, withTime = true) {
  if (!iso) return '—';
  const d = new Date(iso);
  const day = AR_DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + AR_MONTHS[d.getMonth()];
  if (!withTime) return day;
  return day + ' · ' + d.toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' });
}


/* a second click confirms; the browser's own confirm() box blocks some browsers */
function armed(btn, label) {
  if (btn.dataset.armed === '1') { btn.dataset.armed = ''; return true; }
  btn.dataset.armed = '1';
  const was = btn.textContent;
  btn.textContent = label;
  setTimeout(() => { if (btn.dataset.armed === '1') { btn.dataset.armed = ''; btn.textContent = was; } }, 5000);
  return false;
}

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'pill';
  t.style.cssText = 'position:fixed;inset-inline-start:24px;bottom:24px;z-index:60;box-shadow:0 12px 30px -18px rgba(0,0,0,.5);background:#fff';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

async function render() {
  const v = $('view');
  v.innerHTML = '<div class="card"><p class="muted">بنحمّل…</p></div>';
  try {
    if (state.route === 'overview') return await viewOverview(v);
    if (state.route === 'bookings') return await viewBookings(v);
    if (state.route === 'payments') return await viewPayments(v);
    if (state.route === 'services') return await viewServices(v);
    if (state.route === 'analytics') return await viewAnalytics(v);
    if (state.route === 'subscription') return await viewSubscription(v);
    if (state.route === 'settings') return await viewSettings(v);
    if (state.route === 'invoice') return await viewInvoice(v, state.arg);
  } catch (e) {
    if (String(e.message) === 'auth') { localStorage.removeItem(SKEY); location.reload(); return; }
    v.innerHTML = `<div class="card"><p class="err">${esc(e.message)}</p></div>`;
  }
}

/* ---------- overview ---------- */

function bars(series, key, labelFn) {
  const max = Math.max(1, ...series.map((s) => Number(s[key] || 0)));
  return `<div class="bars">${series.map((s) => {
    const v = Number(s[key] || 0);
    const h = Math.round((v / max) * 100);
    return `<div class="bar" title="${esc(labelFn(s))}"><span class="n">${v || ''}</span><i style="height:${Math.max(v ? 6 : 2, h)}%"></i><b>${esc(labelFn(s))}</b></div>`;
  }).join('')}</div>`;
}

function statusTag(s) { return `<span class="tag ${esc(s)}">${esc(STATUS_AR[s] || s)}</span>`; }

async function viewOverview(v) {
  const d = await api('book_console_overview', { p_slug: state.slug });
  const t = d.tiles;
  const diff = Number(t.revenue_month) - Number(t.revenue_prev_month);
  const up = diff >= 0;
  v.innerHTML = `
    <div class="tiles">
      <div class="tile accent">
        <div class="k">قيمة حجوزات الشهر</div>
        <div class="v">${money(t.booked_month, cur())}</div>
        <div class="d">محصّل الشهر ده ${money(t.revenue_month, cur())}${t.revenue_prev_month ? ' · ' + (up ? '▲' : '▼') + ' ' + money(Math.abs(diff), cur()) + ' عن الشهر اللي فات' : ''}</div>
      </div>
      <div class="tile">
        <div class="k">حجوزات النهاردة</div>
        <div class="v">${t.today}</div>
        <div class="d">${t.week} حجز خلال الأسبوع</div>
      </div>
      <div class="tile">
        <div class="k">مستني تأكيد</div>
        <div class="v">${t.pending}</div>
        <div class="d">${t.proofs ? t.proofs + ' إثبات تحويل مستني مراجعة' : 'مفيش إثباتات مستنية'}</div>
      </div>
      <div class="tile">
        <div class="k">فلوس لسه هتتحصل</div>
        <div class="v">${money(t.due, cur())}</div>
        <div class="d">متوسط الحجز ${money(t.avg_ticket, cur())}</div>
      </div>
    </div>

    <div class="grid2">
      <section class="card">
        <div class="head"><h2>حجوزات آخر ١٤ يوم</h2><div class="spacer"></div><span class="label">العدد في اليوم</span></div>
        ${d.series.some((s) => Number(s.count) > 0)
          ? bars(d.series, 'count', (s) => new Date(s.d).getDate())
          : '<p class="empty">مفيش حجوزات في آخر ١٤ يوم. أول ما يجيلك حجز هتلاقيه هنا.</p>'}
      </section>
      <section class="card">
        <div class="head"><h2>أكثر الخدمات</h2></div>
        ${d.top_services.length ? `<div class="split">${d.top_services.map((s) => {
          const max = Math.max(...d.top_services.map((x) => Number(x.count)));
          return `<div class="row"><span>${esc(s.name)}</span><span class="track"><i style="width:${Math.round((Number(s.count) / max) * 100)}%"></i></span><b class="num">${s.count}</b></div>`;
        }).join('')}</div>` : '<p class="empty">لسه مفيش حجوزات.</p>'}
        <div style="margin-top:18px;display:flex;gap:18px;flex-wrap:wrap" class="muted">
          <span>${t.customers} عميل</span><span>${t.no_show_30} عدم حضور في ٣٠ يوم</span>
        </div>
      </section>
    </div>

    <section class="card">
      <div class="head"><h2>الجاي</h2><div class="spacer"></div><a class="btn sm" href="#/bookings">كل الحجوزات</a></div>
      ${d.upcoming.length ? `<div class="table-wrap"><table><thead><tr>
        <th>الموعد</th><th>العميل</th><th>الخدمة</th><th>الحالة</th><th>الإجمالي</th><th>المدفوع</th><th></th></tr></thead><tbody>
        ${d.upcoming.map((k) => `<tr>
          <td class="num">${esc(fmtDate(k.starts_at))}</td>
          <td><b>${esc(k.customer || '—')}</b><br><small class="muted">${esc(k.phone || '')}</small></td>
          <td>${esc(k.service || '—')}</td>
          <td>${statusTag(k.status)}</td>
          <td class="num">${money(k.total, cur())}</td>
          <td class="num">${money(k.paid, cur())}</td>
          <td><button class="btn sm" data-booking="${esc(k.id)}">تفاصيل</button></td>
        </tr>`).join('')}
      </tbody></table></div>` : '<p class="empty">مفيش حجوزات جاية.</p>'}
    </section>`;

  v.querySelectorAll('[data-booking]').forEach((b) => b.addEventListener('click', () => openBooking(b.dataset.booking)));
}

/* ---------- bookings ---------- */

let bkFilter = { status: '', q: '' };

async function viewBookings(v) {
  const d = await api('book_console_bookings', { p_slug: state.slug, p_status: bkFilter.status || null, p_q: bkFilter.q || null, p_limit: 200 });
  const counts = d.counts || {};
  const total = Object.values(counts).reduce((a, b) => a + Number(b), 0);
  v.innerHTML = `
    <section class="card">
      <div class="head">
        <h2>الحجوزات</h2>
        <div class="spacer"></div>
        <input id="q" placeholder="دوّر بالكود أو الاسم أو الموبايل" value="${esc(bkFilter.q)}"
          style="padding:10px 14px;border-radius:999px;border:1px solid var(--line);font-family:var(--font);font-size:.95rem;min-width:260px" />
      </div>
      <div class="chip-row" style="margin-bottom:16px">
        <button class="chip ${!bkFilter.status ? 'on' : ''}" data-st="">الكل (${total})</button>
        ${['pending', 'confirmed', 'completed', 'cancelled', 'no_show'].map((s) =>
          `<button class="chip ${bkFilter.status === s ? 'on' : ''}" data-st="${s}">${STATUS_AR[s]} (${counts[s] || 0})</button>`).join('')}
      </div>
      ${d.rows.length ? `<div class="table-wrap"><table><thead><tr>
        <th>الكود</th><th>الموعد</th><th>العميل</th><th>الخدمة</th><th>الحالة</th><th>الإجمالي</th><th>المدفوع</th><th></th>
      </tr></thead><tbody>
      ${d.rows.map((k) => `<tr>
        <td class="num"><b>${esc(k.reference)}</b></td>
        <td class="num">${esc(fmtDate(k.starts_at))}</td>
        <td><b>${esc(k.customer || '—')}</b><br><small class="muted">${esc(k.phone || '')}</small></td>
        <td>${esc(k.service || '—')}</td>
        <td>${statusTag(k.status)}<br><small class="muted">${k.proofs ? 'إثبات تحويل مرفوع' : esc(PAY_AR[k.payment_status] || k.payment_status)}</small></td>
        <td class="num">${money(k.total, cur())}</td>
        <td class="num">${money(k.paid, cur())}</td>
        <td><button class="btn sm" data-booking="${esc(k.id)}">افتح</button></td>
      </tr>`).join('')}
      </tbody></table></div>` : '<p class="empty">مفيش حجوزات في الفلتر ده.</p>'}
    </section>`;

  v.querySelectorAll('.chip').forEach((c) => c.addEventListener('click', () => { bkFilter.status = c.dataset.st; viewBookings(v); }));
  const q = $('q');
  let timer;
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { bkFilter.q = q.value.trim(); viewBookings(v).then(() => $('q') && $('q').focus()); }, 450); });
  v.querySelectorAll('[data-booking]').forEach((b) => b.addEventListener('click', () => openBooking(b.dataset.booking)));
}

async function openBooking(id) {
  const root = $('modal-root');
  root.innerHTML = '<div class="overlay"><div class="modal"><div class="mbody"><p class="muted">بنحمّل…</p></div></div></div>';
  const d = await api('book_console_booking', { p_slug: state.slug, p_id: id });
  const k = d.booking;
  const proof = (d.proofs || [])[0];
  root.innerHTML = `<div class="overlay"><div class="modal">
    <div class="mhead">
      <h2>${esc(k.reference)}</h2>${statusTag(k.status)}
      <button class="x" id="mclose">✕</button>
    </div>
    <div class="mbody">
      <div class="kv">
        <div><span>الموعد</span><b>${esc(fmtDate(k.starts_at))}</b></div>
        <div><span>الخدمة</span><b>${esc(k.service || '—')}</b></div>
        <div><span>العميل</span><b>${esc(k.customer || '—')}</b></div>
        <div><span>الموبايل</span><b class="num">${esc(k.phone || '—')}</b></div>
        <div><span>الإجمالي</span><b class="num">${money(k.total, k.currency || cur())}</b></div>
        <div><span>المدفوع</span><b class="num">${money(k.paid, k.currency || cur())}</b></div>
        <div><span>الباقي</span><b class="num">${money(Number(k.total) - Number(k.paid), k.currency || cur())}</b></div>
        <div><span>حالة الدفع</span><b>${esc(PAY_AR[k.payment_status] || k.payment_status)}</b></div>
      </div>
      ${k.notes ? `<p class="muted">ملاحظات العميل: ${esc(k.notes)}</p>` : ''}

      ${proof ? `<div class="card" style="box-shadow:none;background:#fafafb">
        <div class="head"><h2 style="font-size:1rem">إثبات التحويل</h2><div class="spacer"></div>
          ${proof.state === 'pending' ? `<button class="btn sm ok" id="pv-ok">تأكيد الاستلام</button><button class="btn sm danger" id="pv-no">رفض</button>` : `<span class="tag ${proof.state === 'approved' ? 'confirmed' : 'cancelled'}">${proof.state === 'approved' ? 'مقبول' : 'مرفوض'}</span>`}
        </div>
        <div class="kv" style="margin-bottom:12px">
          <div><span>المحوّل</span><b>${esc(proof.from_name || '—')}</b></div>
          <div><span>موبايل المحوّل</span><b class="num">${esc(proof.from_phone || '—')}</b></div>
          <div><span>وقت التحويل</span><b>${esc(fmtDate(proof.transferred_at))}</b></div>
          <div><span>الطريقة</span><b>${esc(proof.method || '—')}</b></div>
        </div>
        <img class="proof-img" id="pv-img" alt="إثبات التحويل" />
      </div>` : ''}

      <div>
        <div class="head"><h2 style="font-size:1rem">سجل الحجز</h2></div>
        <div class="timeline">${(d.events || []).length ? d.events.map((e) => `<div><b>${esc(e.type)}</b><span>${esc(fmtDate(e.at))}</span>${e.note ? `<span>· ${esc(e.note)}</span>` : ''}</div>`).join('') : '<p class="muted">مفيش سجل.</p>'}</div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;border-top:1px solid var(--line-soft);padding-top:16px">
        ${k.status === 'pending' ? '<button class="btn ok" data-act="confirm">تأكيد الحجز</button>' : ''}
        ${k.status === 'confirmed' ? '<button class="btn ok" data-act="complete">تم الحضور</button><button class="btn" data-act="no_show">ماحضرش</button>' : ''}
        ${Number(k.paid) < Number(k.total) ? '<button class="btn" data-act="paid">تحصيل المبلغ كاش</button>' : ''}
        <button class="btn" id="inv-btn">الفاتورة</button>
        ${['pending', 'confirmed'].includes(k.status) ? '<button class="btn danger" data-act="cancel">إلغاء الحجز</button>' : ''}
      </div>
    </div>
  </div></div>`;

  const close = () => { root.innerHTML = ''; };
  $('mclose').addEventListener('click', close);
  root.querySelector('.overlay').addEventListener('click', (e) => { if (e.target.classList.contains('overlay')) close(); });

  if (proof) {
    api('book_console_proof', { p_slug: state.slug, p_id: proof.id }).then((p) => {
      if (p.ok) $('pv-img').src = `data:${p.mime};base64,${p.b64}`;
      else $('pv-img').outerHTML = '<p class="muted">الصورة مش متاحة.</p>';
    });
    if (proof.state === 'pending') {
      $('pv-ok').addEventListener('click', async () => { await reviewProof(proof.id, 'approve'); close(); loadBoot(); render(); });
      $('pv-no').addEventListener('click', async () => { await reviewProof(proof.id, 'reject'); close(); loadBoot(); render(); });
    }
  }

  root.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', async () => {
    const act = b.dataset.act;
    if (act === 'cancel' && !armed(b, 'اضغط تاني عشان تلغي')) return;
    b.disabled = true;
    try {
      await api('book_console_booking_set', { p_slug: state.slug, p_id: id, p_action: act, p_reason: act === 'cancel' ? 'إلغاء من الكونسول' : null });
      toast('تم');
      close(); await loadBoot(); render();
    } catch (e) { b.disabled = false; toast('مش زبط: ' + e.message); }
  }));
  $('inv-btn').addEventListener('click', () => { close(); location.hash = '#/invoice/' + id; });
}

/* ---------- payments ---------- */

async function reviewProof(id, decision) {
  try {
    const r = await api('book_console_proof_review', { p_slug: state.slug, p_id: id, p_decision: decision, p_note: null });
    toast(decision === 'approve' ? 'تم تأكيد التحويل' : 'تم رفض الإثبات');
    return r;
  } catch (e) { toast('مش زبط: ' + e.message); throw e; }
}

const GATEWAYS = {
  kashier: {
    name: 'كاشير', help: 'من لوحة كاشير: الـ Merchant ID، والـ API key، والـ Secret key اللي بيوقّع الطلبات.',
    fields: [
      { k: 'merchant_id', label: 'Merchant ID', ph: 'MID-0000-000' },
      { k: 'api_key', label: 'API key', secret: true },
      { k: 'secret', label: 'Secret key', secret: true }
    ]
  },
  paymob: {
    name: 'بايموب', help: 'من لوحة بايموب: Secret key و Public key من Developers ← API keys، والـ Integration ID من Payment Integrations.',
    fields: [
      { k: 'secret_key', label: 'Secret key', secret: true },
      { k: 'public_key', label: 'Public key', ph: 'pk_test_…' },
      { k: 'integration_id', label: 'Integration ID', ph: '123456' }
    ]
  }
};

function gwCard(provider, gw) {
  const g = GATEWAYS[provider];
  const status = gw ? gw.status : 'unverified';
  const badge = { verified: ['confirmed', 'متوصلة ومتأكدة'], checking: ['pending', 'بنراجع المفاتيح'], error: ['cancelled', 'المفاتيح مرفوضة'], off: ['neutral', 'مقفولة'], unverified: ['neutral', 'مش متوصلة'] }[status] || ['neutral', status];
  const fields = (gw && gw.fields) || {};
  return `<div class="card" style="box-shadow:none;background:#fff">
    <div class="head">
      <h2 style="font-size:1.02rem">${esc(g.name)}</h2>
      <span class="tag ${badge[0]}">${badge[1]}</span>
      <div class="spacer"></div>
      ${status === 'verified' || status === 'error' ? `<button class="btn sm ghost" data-gw-off="${provider}">افصل</button>` : ''}
    </div>
    <p class="muted" style="font-size:.92rem;margin-bottom:14px">${esc(g.help)}</p>
    ${gw && gw.error ? `<p class="err" style="margin-bottom:12px">${esc(gw.error)}</p>` : ''}
    <div class="form-grid">
      ${g.fields.map((f) => `<label class="field"><span>${esc(f.label)}</span>
        <input data-gwf="${provider}:${f.k}" type="${f.secret ? 'password' : 'text'}" placeholder="${esc(fields[f.k] || f.ph || '')}" autocomplete="off" /></label>`).join('')}
      <label class="field"><span>البيئة</span>
        <select data-gwm="${provider}">
          <option value="test" ${(!gw || gw.mode === 'test') ? 'selected' : ''}>تجريبي (Test)</option>
          <option value="live" ${gw && gw.mode === 'live' ? 'selected' : ''}>حقيقي (Live)</option>
        </select></label>
    </div>
    <button class="btn primary" data-gw-save="${provider}">${status === 'verified' ? 'حدّث المفاتيح وارجع أتأكد' : 'احفظ وتأكد'}</button>
  </div>`;
}

async function saveGateway(provider) {
  const btn = document.querySelector(`[data-gw-save="${provider}"]`);
  const fields = {};
  document.querySelectorAll(`[data-gwf^="${provider}:"]`).forEach((i) => {
    const v = i.value.trim();
    if (v) fields[i.dataset.gwf.split(':')[1]] = v;
  });
  const mode = document.querySelector(`[data-gwm="${provider}"]`).value;
  btn.disabled = true; btn.textContent = 'بنحفظ ونراجع…';
  try {
    const r = await api('book_console_gateway_save', { p_slug: state.slug, p_provider: provider, p_mode: mode, p_fields: fields });
    if (!r.ok) { toast(r.error === 'missing' ? 'اقرا الحقول المطلوبة كلها' : 'مش زبط'); btn.disabled = false; btn.textContent = 'احفظ وتأكد'; return; }
    for (let i = 0; i < 8; i++) {
      await new Promise((res) => setTimeout(res, 1200));
      const c = await api('book_console_gateway_check', { p_slug: state.slug, p_provider: provider });
      if (c.status !== 'checking') { toast(c.status === 'verified' ? 'المفاتيح اتأكدت ✓' : 'المفاتيح مرفوضة'); await loadBoot(); render(); return; }
    }
    toast('المراجعة اتأخرت، جرّب تحديث الصفحة');
  } catch (e) { toast('مش زبط: ' + e.message); }
  btn.disabled = false; btn.textContent = 'احفظ وتأكد';
}

async function viewPayments(v) {
  const d = await api('book_console_payments', { p_slug: state.slug });
  const gwBy = {};
  (d.gateways || []).forEach((g) => { gwBy[g.provider] = g; });
  v.innerHTML = `
    <div class="tiles">
      <div class="tile accent"><div class="k">المحصّل الشهر ده</div><div class="v">${money(d.totals.collected_month, cur())}</div><div class="d">من المدفوعات المؤكدة</div></div>
      <div class="tile"><div class="k">إثباتات مستنية</div><div class="v">${d.totals.pending_proofs}</div><div class="d">محتاجة مراجعتك</div></div>
      <div class="tile"><div class="k">فلوس لسه عند العملاء</div><div class="v">${money(d.totals.awaiting_money, cur())}</div><div class="d">حجوزات مؤكدة أو مستنية</div></div>
    </div>

    <section class="card">
      <div class="head"><h2>إثباتات التحويل</h2><div class="spacer"></div><span class="label">${(d.proofs || []).length} إثبات</span></div>
      ${(d.proofs || []).length ? `<div class="table-wrap"><table><thead><tr>
        <th>الحجز</th><th>العميل</th><th>المبلغ</th><th>المحوّل</th><th>وقت التحويل</th><th>الحالة</th><th></th>
      </tr></thead><tbody>
      ${d.proofs.map((p) => `<tr>
        <td class="num"><b>${esc(p.reference || '—')}</b><br><small class="muted">${esc(fmtDate(p.starts_at))}</small></td>
        <td>${esc(p.customer || '—')}<br><small class="muted">${esc(p.phone || '')}</small></td>
        <td class="num">${money(p.amount, cur())}</td>
        <td>${esc(p.from_name || '—')}<br><small class="muted">${esc(p.from_phone || '')} · ${esc(p.method || '—')}</small></td>
        <td class="num">${esc(fmtDate(p.transferred_at))}</td>
        <td><span class="tag ${p.state === 'pending' ? 'pending' : p.state === 'approved' ? 'confirmed' : 'cancelled'}">${p.state === 'pending' ? 'مستني' : p.state === 'approved' ? 'مقبول' : 'مرفوض'}</span></td>
        <td><button class="btn sm" data-proof="${esc(p.id)}">راجع</button></td>
      </tr>`).join('')}</tbody></table></div>` : '<p class="empty">مفيش إثباتات تحويل لسه.</p>'}
    </section>

    <div class="grid2 even">
      <section class="card">
        <div class="head"><h2>طرق الدفع</h2><div class="spacer"></div><button class="btn sm" id="add-method">إضافة طريقة</button></div>
        ${(d.methods || []).length ? `<div style="display:grid;gap:12px">${d.methods.map((m) => `
          <div style="display:flex;gap:12px;align-items:center;border:1px solid var(--line);border-radius:14px;padding:12px 16px">
            <div style="flex:1">
              <b>${esc(m.label)}</b> <span class="tag neutral">${esc(KIND_AR[m.kind] || m.kind)}</span>
              ${m.active ? '' : '<span class="tag cancelled">مقفولة</span>'}
              <div class="muted" style="font-size:.9rem">${esc(m.handle || m.account_number || m.fawry_code || m.iban || m.account_name || '—')}</div>
            </div>
            <button class="btn sm ghost" data-method="${esc(m.id)}">تعديل</button>
          </div>`).join('')}</div>` : '<p class="empty">مفيش طرق دفع. ضيف إنستاباي أو فودافون كاش عشان العملاء يحوّلوا.</p>'}
      </section>

      <section class="card">
        <div class="head"><h2>بوابات الدفع الإلكتروني</h2></div>
        <p class="muted" style="font-size:.92rem;margin-bottom:16px">البوابة بتظهر للعملاء بس لما مفاتيحها تتأكد من عند المزوّد نفسه. من غير مفاتيح صح، مش هتظهر ولا هتشتغل.</p>
        <div style="display:grid;gap:14px">
          ${gwCard('kashier', gwBy.kashier)}
          ${gwCard('paymob', gwBy.paymob)}
        </div>
      </section>
    </div>`;

  v.querySelectorAll('[data-proof]').forEach((b) => b.addEventListener('click', () => openProof(b.dataset.proof)));
  v.querySelectorAll('[data-gw-save]').forEach((b) => b.addEventListener('click', () => saveGateway(b.dataset.gwSave)));
  v.querySelectorAll('[data-gw-off]').forEach((b) => b.addEventListener('click', async (ev) => {
    if (!armed(ev.currentTarget, 'اضغط تاني عشان تفصل')) return;
    await api('book_console_gateway_off', { p_slug: state.slug, p_provider: b.dataset.gwOff });
    await loadBoot(); render();
  }));
  $('add-method').addEventListener('click', () => openMethod(null));
  v.querySelectorAll('[data-method]').forEach((b) => b.addEventListener('click', () => openMethod((d.methods || []).find((m) => m.id === b.dataset.method))));
}

async function openProof(id) {
  const root = $('modal-root');
  root.innerHTML = '<div class="overlay"><div class="modal"><div class="mbody"><p class="muted">بنحمّل…</p></div></div></div>';
  const p = await api('book_console_proof', { p_slug: state.slug, p_id: id });
  root.innerHTML = `<div class="overlay"><div class="modal" style="max-width:760px">
    <div class="mhead"><h2>إثبات التحويل</h2><button class="x" id="mclose">✕</button></div>
    <div class="mbody">
      ${p.ok ? `<img class="proof-img" src="data:${p.mime};base64,${p.b64}" alt="إثبات التحويل" />` : '<p class="muted">الصورة مش متاحة.</p>'}
      <div style="display:flex;gap:8px">
        <button class="btn ok" id="p-ok">تأكيد الاستلام</button>
        <button class="btn danger" id="p-no">رفض الإثبات</button>
      </div>
    </div></div></div>`;
  const close = () => { root.innerHTML = ''; };
  $('mclose').addEventListener('click', close);
  $('p-ok').addEventListener('click', async () => { await reviewProof(id, 'approve'); close(); await loadBoot(); render(); });
  $('p-no').addEventListener('click', async () => { await reviewProof(id, 'reject'); close(); await loadBoot(); render(); });
}

async function openMethod(m) {
  const root = $('modal-root');
  const kinds = Object.entries(KIND_AR).filter(([k]) => k !== 'payment_link');
  root.innerHTML = `<div class="overlay"><div class="modal" style="max-width:640px">
    <div class="mhead"><h2>${m ? 'تعديل طريقة دفع' : 'طريقة دفع جديدة'}</h2><button class="x" id="mclose">✕</button></div>
    <div class="mbody">
      <div class="form-grid">
        <label class="field"><span>النوع</span><select id="m-kind">${kinds.map(([k, l]) => `<option value="${k}" ${m && m.kind === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        <label class="field"><span>الاسم اللي العميل يشوفه</span><input id="m-label" value="${esc(m ? m.label : '')}" placeholder="إنستاباي" /></label>
        <label class="field"><span>اسم صاحب الحساب</span><input id="m-acc" value="${esc(m ? (m.account_name || '') : '')}" /></label>
        <label class="field"><span>الرقم / اللينك / الكود</span><input id="m-handle" value="${esc(m ? (m.handle || m.account_number || m.fawry_code || '') : '')}" placeholder="01xxxxxxxxx أو لينك" /></label>
        <label class="field"><span>اسم البنك (لتحويل بنكي)</span><input id="m-bank" value="${esc(m ? (m.bank_name || '') : '')}" /></label>
        <label class="field"><span>IBAN</span><input id="m-iban" value="${esc(m ? (m.iban || '') : '')}" /></label>
      </div>
      <label class="field"><span>تعليمات للعميل</span><textarea id="m-instr" placeholder="مثال: حوّل المقدم وبعدها ارفع صورة التحويل">${esc(m ? (m.instructions || '') : '')}</textarea></label>
      <label class="field" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="m-active" style="width:auto" ${!m || m.active ? 'checked' : ''} /><span style="margin:0">ظاهرة للعملاء</span></label>
      <div style="display:flex;gap:8px">
        <button class="btn primary" id="m-save">حفظ</button>
        ${m ? '<button class="btn danger" id="m-del">حذف</button>' : ''}
      </div>
    </div></div></div>`;
  const close = () => { root.innerHTML = ''; };
  $('mclose').addEventListener('click', close);
  $('m-save').addEventListener('click', async () => {
    const body = {
      id: m ? m.id : null, kind: $('m-kind').value, label: $('m-label').value.trim(),
      account_name: $('m-acc').value.trim(), handle: $('m-handle').value.trim(),
      bank_name: $('m-bank').value.trim(), iban: $('m-iban').value.trim(),
      instructions: $('m-instr').value.trim(), active: $('m-active').checked
    };
    try {
      const r = await api('book_console_method_save', { p_slug: state.slug, p_method: body });
      if (!r.ok) { toast(r.error === 'label' ? 'اكتب اسم للطريقة' : 'راجع البيانات'); return; }
      close(); await loadBoot(); render();
    } catch (e) { toast('مش زبط: ' + e.message); }
  });
  if (m) $('m-del').addEventListener('click', async (ev) => {
    if (!armed(ev.currentTarget, 'اضغط تاني للتأكيد')) return;
    await api('book_console_method_del', { p_slug: state.slug, p_id: m.id });
    close(); render();
  });
}

/* ---------- services ---------- */

async function viewServices(v) {
  const d = await api('book_console_services', { p_slug: state.slug });
  v.innerHTML = `
    <section class="card">
      <div class="head">
        <h2>الخدمات</h2><div class="spacer"></div>
        <span class="label">${d.services.length} خدمة</span>
        <button class="btn primary" id="add-svc">خدمة جديدة</button>
      </div>
      ${d.services.length ? `<div class="svc-grid">${d.services.map((s) => `
        <article class="svc" data-svc="${esc(s.id)}">
          <div class="shots">
            ${(s.photos || []).length ? '' : '<span class="shots-empty">مفيش صور للخدمة دي — اضغط + وارفع من جهازك</span>'}
            ${(s.photos || []).map((p) => `<div class="shot" data-photo="${esc(p.id)}">
              <img alt="" data-src="${esc(p.id)}" />
              ${p.cover ? '<span class="cover">الغلاف</span>' : ''}
              <button class="x" data-del="${esc(p.id)}" title="حذف">✕</button>
            </div>`).join('')}
            <label class="shot add" title="إضافة صورة">+<input type="file" accept="image/*" multiple hidden data-add="${esc(s.id)}" /></label>
          </div>
          <div class="body">
            <div class="row"><b>${esc(s.name)}</b><span class="price num">${money(s.price, cur())}</span></div>
            <div class="meta">${s.min} دقيقة · ${s.capacity > 1 ? 'حتى ' + s.capacity + ' أشخاص' : 'فردي'} · ${s.active ? 'شغالة' : 'موقوفة'}</div>
            <div class="meta">${(s.photos || []).length} صورة · ${s.bookings30} حجز في ٣٠ يوم</div>
            <div class="acts">
              <button class="btn sm" data-edit="${esc(s.id)}">تعديل</button>
              ${(s.photos || []).some((p) => p.cover) ? '' : ''}
            </div>
          </div>
        </article>`).join('')}</div>` : '<p class="empty">مفيش خدمات. ضيف أول خدمة.</p>'}
    </section>`;

  // load cover photos in the background
  v.querySelectorAll('img[data-src]').forEach(async (img) => {
    try {
      const p = await api('book_console_photo_get', { p_slug: state.slug, p_id: img.dataset.src });
      if (p.ok) img.src = `data:${p.mime};base64,${p.b64}`;
    } catch {}
  });

  $('add-svc').addEventListener('click', () => openService(null));
  v.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => openService(d.services.find((s) => s.id === b.dataset.edit))));
  v.querySelectorAll('[data-add]').forEach((inp) => inp.addEventListener('change', async () => {
    const files = [...inp.files].slice(0, 10);
    const sid = inp.dataset.add;
    for (const f of files) {
      if (f.size > 4 * 1024 * 1024) { toast('الصورة ' + f.name + ' أكبر من ٤ ميجا'); continue; }
      const b64 = await fileB64(f);
      const r = await api('book_console_photo_add', { p_slug: state.slug, p_service: sid, p_mime: f.type || 'image/jpeg', p_b64: b64 });
      if (!r.ok) toast(r.error === 'too_many' ? 'الحد ١٠ صور للخدمة' : 'الصورة مش زبطت');
    }
    render();
  }));
  v.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!armed(b, 'تأكيد الحذف')) return;
    await api('book_console_photo_del', { p_slug: state.slug, p_id: b.dataset.del });
    render();
  }));
  v.querySelectorAll('.shot[data-photo]').forEach((shot) => shot.addEventListener('click', async (e) => {
    if (e.target.dataset.del) return;
    await api('book_console_photo_cover', { p_slug: state.slug, p_id: shot.dataset.photo });
    toast('بقت الغلاف');
    render();
  }));
}

function fileB64(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

function openService(s) {
  const root = $('modal-root');
  root.innerHTML = `<div class="overlay"><div class="modal" style="max-width:680px">
    <div class="mhead"><h2>${s ? 'تعديل خدمة' : 'خدمة جديدة'}</h2><button class="x" id="mclose">✕</button></div>
    <div class="mbody">
      <div class="form-grid">
        <label class="field"><span>اسم الخدمة</span><input id="s-name" value="${esc(s ? s.name : '')}" placeholder="قص وتصفيف الشعر" /></label>
        <label class="field"><span>السعر</span><input id="s-price" type="number" min="0" step="1" value="${esc(s ? s.price : '')}" /></label>
        <label class="field"><span>المدة (دقيقة)</span><input id="s-min" type="number" min="5" step="5" value="${esc(s ? s.min : 30)}" /></label>
        <label class="field"><span>عدد الأشخاص في الموعد</span><input id="s-cap" type="number" min="1" step="1" value="${esc(s ? s.capacity : 1)}" /></label>
        <label class="field"><span>طريقة الدفع</span><select id="s-mode">
          <option value="on_arrival" ${s && s.mode === 'on_arrival' ? 'selected' : ''}>الدفع عند الحضور</option>
          <option value="deposit" ${s && s.mode === 'deposit' ? 'selected' : ''}>مقدم قبل الموعد</option>
          <option value="online_full" ${s && s.mode === 'online_full' ? 'selected' : ''}>دفع كامل أونلاين</option>
        </select></label>
        <label class="field"><span>قيمة المقدم</span><input id="s-dep" type="number" min="0" step="1" value="${esc(s && s.deposit != null ? s.deposit : '')}" /></label>
      </div>
      <label class="field"><span>وصف قصير</span><textarea id="s-desc">${esc(s ? (s.desc || '') : '')}</textarea></label>
      <label class="field" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="s-active" style="width:auto" ${!s || s.active ? 'checked' : ''} /><span style="margin:0">الخدمة شغالة وبتظهر في صفحة الحجز</span></label>
      <div style="display:flex;gap:8px">
        <button class="btn primary" id="s-save">حفظ</button>
        ${s ? '<button class="btn danger" id="s-del">حذف الخدمة</button>' : ''}
      </div>
    </div></div></div>`;
  const close = () => { root.innerHTML = ''; };
  $('mclose').addEventListener('click', close);
  $('s-save').addEventListener('click', async () => {
    const body = {
      id: s ? s.id : null, name: $('s-name').value.trim(), price: $('s-price').value,
      min: $('s-min').value, capacity: $('s-cap').value, mode: $('s-mode').value,
      deposit: $('s-dep').value, desc: $('s-desc').value.trim(), active: $('s-active').checked
    };
    try {
      const r = await api('book_console_service_save', { p_slug: state.slug, p_service: body });
      if (!r.ok) { toast(r.error === 'name' ? 'اكتب اسم الخدمة' : r.error === 'duration' ? 'المدة لازم ٥ دقايق على الأقل' : 'راجع البيانات'); return; }
      close(); render();
    } catch (e) { toast('مش زبط: ' + e.message); }
  });
  if (s) $('s-del').addEventListener('click', async (ev) => {
    if (!armed(ev.currentTarget, 'اضغط تاني للتأكيد')) return;
    const r = await api('book_console_service_del', { p_slug: state.slug, p_id: s.id });
    toast(r.archived ? 'الخدمة اتقفلت (عليها حجوزات)' : 'الخدمة اتمسحت');
    close(); render();
  });
}

/* ---------- analytics ---------- */

let anDays = 30;

async function viewAnalytics(v) {
  const d = await api('book_console_analytics', { p_slug: state.slug, p_days: anDays });
  const k = d.kpis;
  const moneyMax = Math.max(1, ...d.series.map((s) => Number(s.booked || 0)));
  const statusMax = Math.max(1, ...d.status_split.map((s) => Number(s.count)));
  v.innerHTML = `
    <div class="card" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <span class="label" style="margin-inline-end:6px">الفترة</span>
      ${[7, 30, 90].map((n) => `<button class="chip ${anDays === n ? 'on' : ''}" data-days="${n}">${n} يوم</button>`).join('')}
    </div>

    <div class="tiles">
      <div class="tile accent"><div class="k">قيمة الحجوزات</div><div class="v">${money(k.booked, cur())}</div><div class="d">${k.bookings} حجز في الفترة · محصّل ${money(k.revenue, cur())}</div></div>
      <div class="tile"><div class="k">متوسط الحجز</div><div class="v">${money(k.avg_ticket, cur())}</div><div class="d">على قيمة الحجوزات</div></div>
      <div class="tile"><div class="k">إلغاءات</div><div class="v">${k.cancelled}</div><div class="d">${k.no_show} عدم حضور</div></div>
      <div class="tile"><div class="k">العملاء</div><div class="v">${k.customers}</div><div class="d">${k.new_customers} جديد · ${k.repeat_customers} بيكرروا</div></div>
    </div>

    <section class="card">
      <div class="head"><h2>قيمة الحجوزات اليومية</h2><div class="spacer"></div><span class="label">أعلى يوم ${money(moneyMax, cur())}</span></div>
      ${d.series.some((s) => Number(s.booked) > 0) ? '' : '<p class="empty">مفيش حجوزات في الفترة دي.</p>'}
      <div class="bars" style="height:220px;display:${d.series.some((s) => Number(s.booked) > 0) ? 'flex' : 'none'}">
        ${d.series.map((s) => `<div class="bar" title="${esc(s.d)} · ${money(s.booked, cur())} قيمة · ${money(s.money, cur())} محصّل">
          <i style="height:${Math.max(Number(s.booked) ? 6 : 2, Math.round((Number(s.booked) / moneyMax) * 100))}%;background:${Number(s.booked) ? 'var(--brand)' : '#e9e9ee'}"></i>
          <b>${new Date(s.d).getDate()}</b></div>`).join('')}
      </div>
    </section>

    <div class="grid2 even">
      <section class="card">
        <div class="head"><h2>حالات الحجوزات</h2></div>
        <div class="split">
          ${d.status_split.map((s) => `<div class="row"><span>${esc(STATUS_AR[s.status] || s.status)}</span>
            <span class="track"><i style="width:${Math.round((Number(s.count) / statusMax) * 100)}%"></i></span>
            <b class="num">${s.count}</b></div>`).join('') || '<p class="empty">مفيش بيانات.</p>'}
        </div>
      </section>
      <section class="card">
        <div class="head"><h2>الخدمات الأعلى إيرادًا</h2></div>
        ${d.top_services.length ? `<div class="table-wrap"><table><thead><tr><th>الخدمة</th><th>حجوزات</th><th>إيراد</th></tr></thead><tbody>
          ${d.top_services.map((s) => `<tr><td>${esc(s.name)}</td><td class="num">${s.count}</td><td class="num">${money(s.money, cur())}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="empty">مفيش بيانات.</p>'}
      </section>
    </div>

    <div class="grid2 even">
      <section class="card">
        <div class="head"><h2>أنشط الأيام</h2></div>
        ${bars(d.by_weekday.map((x) => ({ d: x.dow, count: x.count })), 'count', (s) => AR_DAYS[s.d].replace('ال', ''))}
      </section>
      <section class="card">
        <div class="head"><h2>أنشط الساعات</h2></div>
        ${bars(d.by_hour.map((x) => ({ d: x.h, count: x.count })), 'count', (s) => String(s.d))}
      </section>
    </div>`;

  v.querySelectorAll('[data-days]').forEach((b) => b.addEventListener('click', () => { anDays = Number(b.dataset.days); render(); }));
}

/* ---------- subscription ---------- */


async function viewSubscription(v) {
  const sub = state.boot.subscription;
  const SUB_AR = { active: 'نشط', trialing: 'تجربة', trial: 'تجربة', expired: 'منتهي', cancelled: 'ملغي', pending: 'مستني الدفع' };
  const ends = sub && sub.ends_at ? new Date(sub.ends_at) : null;
  const daysLeft = ends ? Math.max(0, Math.ceil((ends - Date.now()) / 86400000)) : null;
  let data;
  try { data = await api('book_console_plans', { p_slug: state.slug }); } catch (e) { data = { plans: [], current: 'basic' }; }
  const plans = data.plans || [];
  const currentCode = data.current || 'basic';
  const current = plans.find((p) => p.code === currentCode) || plans[0] || null;
  v.innerHTML = `
    <div class="tiles">
      <div class="tile accent">
        <div class="k">الباقة الحالية</div>
        <div class="v">${current ? esc(current.name) : 'مفيش باقة'}</div>
        <div class="d">${current ? money(current.price, cur()) + ' في الشهر' : 'اختار باقة من تحت'}</div>
      </div>
      <div class="tile"><div class="k">السعر الشهري</div><div class="v">${current ? money(current.price, cur()) : '—'}</div><div class="d">${sub && sub.paid_at ? 'آخر دفعة ' + fmtDate(sub.paid_at, false) : 'أول أسبوع مجاني، وبعدها السعر الشهري'}</div></div>
      <div class="tile"><div class="k">الحالة</div><div class="v" style="font-size:1.35rem">${sub ? esc(SUB_AR[sub.status] || sub.status || '—') : 'لسه مفيش'}</div><div class="d">${daysLeft !== null ? 'فاضل ' + daysLeft + ' يوم على التجديد' : 'الدفع بيتسجّل من لوحة سهلهالي'}</div></div>
    </div>

    <section class="card">
      <div class="head"><h2>الباقات</h2><div class="spacer"></div><span class="label">الأسعار شهريًا بالجنيه</span></div>
      <div class="plans">
        ${plans.map((p) => `<div class="plan ${p.available ? '' : 'off'} ${p.code === currentCode ? 'current' : ''}">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <h3>${esc(p.name)}</h3>
            ${p.recommended ? '<span class="tag confirmed">الأنسب ليك</span>' : ''}
            ${p.code === currentCode ? '<span class="tag neutral">باقتك الحالية</span>' : ''}
          </div>
          <p class="muted" style="font-size:.9rem;margin:4px 0 0">${esc(p.tagline || '')}</p>
          <div class="price num">${money(p.price, cur())} <small>/ ${esc(p.period || 'شهر')}</small></div>
          <ul>${(p.features || []).map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
          ${p.code === currentCode
            ? '<button class="btn" disabled>باقتك الحالية</button>'
            : `<button class="btn primary" data-plan="${esc(p.code)}">اطلب الباقة دي</button>`}
        </div>`).join('')}
      </div>
    </section>

    <section class="card">
      <div class="head"><h2>إيه اللي في اشتراكك</h2></div>
      <p class="muted">أول أسبوع مجاني، وبعدها السعر الشهري. تقدر تلغي في أي وقت، وبياناتك بتفضل محفوظة.</p>
      <p class="muted" style="margin-top:10px">الترقية بتتظبط من سهلهالي: اضغط «اطلب الباقة دي» وهنكلمك، أو كلّمنا على واتساب. مفيش خصم تلقائي من الكارت.</p>
    </section>`;
  v.querySelectorAll('[data-plan]').forEach((b) => b.addEventListener('click', async () => {
    if (b.dataset.sent === '1') return;
    b.dataset.sent = '1'; b.disabled = true;
    const p = plans.find((x) => x.code === b.dataset.plan);
    try {
      const r = await api('book_console_plan_request', { p_slug: state.slug, p_code: b.dataset.plan });
      if (!r || !r.ok) throw new Error('plan');
      b.textContent = 'الطلب اتسجل';
      toast(`طلبك اتسجل: باقة ${p ? p.name : ''}. سهلهالي هتكلمك لتأكيد الترقية.`);
    } catch (e) {
      b.dataset.sent = ''; b.disabled = false;
      toast('الطلب مامشيش، جرّب تاني.');
    }
  }));
}

/* ---------- settings ---------- */

async function viewSettings(v) {
  const b = state.boot.business, s = state.boot.settings || {};
  v.innerHTML = `
    <section class="card">
      <div class="head"><h2>بيانات البيزنس</h2></div>
      <div class="form-grid">
        <label class="field"><span>اسم البيزنس</span><input id="b-name" value="${esc(b.name)}" /></label>
        <label class="field"><span>الموبايل</span><input id="b-phone" value="${esc(b.phone || '')}" /></label>
        <label class="field"><span>الإيميل</span><input id="b-email" value="${esc(b.email || '')}" /></label>
        <label class="field"><span>العنوان</span><input id="b-address" value="${esc(b.address || '')}" /></label>
        <label class="field"><span>المدينة</span><input id="b-city" value="${esc(b.city || '')}" /></label>
        <label class="field"><span>لون البيزنس</span>
          <div style="display:flex;gap:10px;align-items:center">
            <input id="b-brand" type="color" value="${esc(b.brand || '#6d28d9')}" />
            <input id="b-brand-hex" value="${esc(b.brand || '#6d28d9')}" style="flex:1" />
          </div>
        </label>
      </div>
    </section>

    <section class="card">
      <div class="head"><h2>قواعد الحجز</h2></div>
      <div class="form-grid">
        <label class="field"><span>أقل مدة قبل الحجز (دقيقة)</span><input id="s-notice" type="number" value="${esc(s.min_notice_min || 60)}" /></label>
        <label class="field"><span>أقصى مدة للحجز قبلها (يوم)</span><input id="s-advance" type="number" value="${esc(s.max_advance_days || 90)}" /></label>
        <label class="field"><span>مدة الموعد (دقيقة)</span><input id="s-interval" type="number" value="${esc(s.slot_interval_min || 30)}" /></label>
        <label class="field"><span>السماح بالإلغاء قبل الموعد (ساعة)</span><input id="s-window" type="number" value="${esc(s.cancellation_window_hours || 24)}" /></label>
        <label class="field"><span>نسبة المقدم %</span><input id="s-deposit" type="number" value="${esc(s.deposit_percent || 0)}" /></label>
        <label class="field"><span>أقصى حجوزات في اليوم</span><input id="s-maxday" type="number" value="${esc(s.max_per_day || 60)}" /></label>
      </div>
      <label class="field" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="s-approval" style="width:auto" ${s.requires_approval ? 'checked' : ''} /><span style="margin:0">الحجز يحتاج تأكيد مني قبل ما يتأكد</span></label>
    </section>

    <section class="card">
      <div class="head"><h2>الفاتورة</h2></div>
      <div class="form-grid">
        <label class="field"><span>بادئة رقم الفاتورة</span><input id="i-prefix" value="${esc(s.invoice_prefix || 'INV-')}" /></label>
        <label class="field"><span>آخر رقم فاتورة</span><input value="${esc(s.invoice_next_number || 1)}" disabled /></label>
      </div>
      <label class="field"><span>شروط الإلغاء اللي تطلع في الفاتورة</span><textarea id="i-terms">${esc(s.invoice_terms_ar || '')}</textarea></label>
      <label class="field"><span>سطر أسفل الفاتورة</span><input id="i-footer" value="${esc(s.invoice_footer_ar || '')}" /></label>
      <button class="btn primary" id="save-all">حفظ الإعدادات</button>
    </section>`;

  $('b-brand').addEventListener('input', () => { $('b-brand-hex').value = $('b-brand').value; });
  $('b-brand-hex').addEventListener('input', () => { const v = $('b-brand-hex').value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) $('b-brand').value = v; });
  $('save-all').addEventListener('click', async () => {
    const body = {
      name: $('b-name').value.trim(), phone: $('b-phone').value.trim(), email: $('b-email').value.trim(),
      address: $('b-address').value.trim(), city: $('b-city').value.trim(), brand: $('b-brand-hex').value.trim() || $('b-brand').value,
      min_notice: $('s-notice').value, max_advance: $('s-advance').value, interval: $('s-interval').value,
      window: $('s-window').value, deposit: $('s-deposit').value, max_per_day: $('s-maxday').value,
      approval: $('s-approval').checked, invoice_prefix: $('i-prefix').value.trim(),
      invoice_terms: $('i-terms').value.trim(), invoice_footer: $('i-footer').value.trim()
    };
    try {
      await api('book_console_settings_save', { p_slug: state.slug, p_data: body });
      await loadBoot();
      toast('الإعدادات اتحفظت');
    } catch (e) { toast('مش زبط: ' + e.message); }
  });
}

/* ---------- invoice ---------- */

async function viewInvoice(v, bookingId) {
  if (!bookingId) { v.innerHTML = '<div class="card"><p class="empty">اختار حجز الأول.</p></div>'; return; }
  let d = await api('book_console_invoice', { p_slug: state.slug, p_booking: bookingId, p_issue: false });
  if (!d.ok) { v.innerHTML = '<div class="card"><p class="err">مش لاقي الحجز.</p></div>'; return; }
  const issued = d.number && d.number !== 'مسودة';

  const draw = () => {
    const b = d.business, k = d.booking, c = d.customer || {}, s = d.service || {};
    const curC = k.currency || cur();
    const unit = Number(s.price || k.subtotal || 0);
    v.innerHTML = `
      <div class="inv-page" style="padding:0">
        <div class="no-print" style="display:flex;gap:8px;margin-bottom:18px;flex-wrap:wrap">
          <a class="btn ghost" href="#/bookings">رجوع للحجوزات</a>
          <div class="spacer" style="flex:1"></div>
          ${issued ? '' : '<button class="btn primary" id="issue">إصدار رقم فاتورة</button>'}
          <button class="btn" id="print">طباعة / PDF</button>
        </div>

        <div class="sheet inv2">
          <div class="inv2-band">
            <div class="inv2-who">
              ${b.logo ? `<img class="inv2-logo" src="${esc(b.logo)}" alt="" />` : `<div class="inv2-logo inv2-logo-empty">${esc((b.name || '؟').trim().charAt(0))}</div>`}
              <div class="inv2-names">
                <h1>${esc(b.name)}</h1>
                <p>${esc([b.address, b.city].filter(Boolean).join(' · ') || '')}</p>
                <p class="num">${esc([b.phone, b.email].filter(Boolean).join(' · ') || '')}</p>
              </div>
            </div>
            <div class="inv2-meta">
              <span class="inv2-tag">فاتورة</span>
              <b class="inv2-number num">${esc(d.number)}</b>
              <div class="inv2-pair"><span>التاريخ</span><b class="num">${esc(fmtDate(d.issued_at, false))}</b></div>
              <div class="inv2-pair"><span>كود الحجز</span><b class="num">${esc(k.reference)}</b></div>
            </div>
          </div>

          <div class="inv2-strip">
            ${Number(k.due) <= 0
              ? '<span class="inv2-stamp paid">مدفوع بالكامل</span>'
              : `<span class="inv2-stamp due">متبقي ${money(k.due, curC)}</span>`}
            <span class="inv2-chip">طريقة الدفع: ${esc(METHOD_AR[d.paid_via] || (Number(k.paid) > 0 ? 'تحويل' : 'لسه ماتدفعش'))}</span>
            <span class="inv2-chip">${esc(STATUS_AR[k.status] || k.status)}</span>
          </div>

          <div class="inv2-blocks">
            <div>
              <h4>العميل</h4>
              <p><b>${esc(c.name || '—')}</b></p>
              <p class="num">${esc(c.phone || '')}</p>
              <p>${esc(c.email || '')}</p>
            </div>
            <div>
              <h4>الموعد</h4>
              <p>${esc(fmtDate(k.starts_at))}</p>
              <p class="muted">${esc(s.name || '')}</p>
            </div>
            <div>
              <h4>البيزنس</h4>
              <p>${esc(b.name)}</p>
              <p class="num">${esc(b.phone || '')}</p>
              <p>${esc(b.email || '')}</p>
            </div>
          </div>

          <table class="inv2-table">
            <thead><tr>
              <th style="width:46%">الخدمة</th>
              <th class="num">المدة</th>
              <th class="num">الكمية</th>
              <th class="num">سعر الوحدة</th>
              <th class="num">الإجمالي</th>
            </tr></thead>
            <tbody>
              <tr>
                <td><b>${esc(s.name || 'خدمة')}</b>${k.notes ? `<br><small class="muted">${esc(k.notes)}</small>` : ''}</td>
                <td class="num">${esc(s.min ? s.min + ' دقيقة' : '—')}</td>
                <td class="num">1</td>
                <td class="num">${money(unit, curC)}</td>
                <td class="num"><b>${money(k.subtotal, curC)}</b></td>
              </tr>
            </tbody>
          </table>

          <div class="inv2-sum">
            <div class="inv2-lines">
              <div><span>المجموع</span><b class="num">${money(k.subtotal, curC)}</b></div>
              ${Number(k.discount) ? `<div><span>الخصم</span><b class="num">- ${money(k.discount, curC)}</b></div>` : ''}
              ${Number(k.tax) ? `<div><span>الضريبة</span><b class="num">${money(k.tax, curC)}</b></div>` : ''}
            </div>
            <div class="inv2-total">
              <span>الإجمالي</span>
              <div class="inv2-amount"><span class="num">${new Intl.NumberFormat('ar-EG-u-nu-latn', { maximumFractionDigits: 2 }).format(Number(k.total || 0))}</span> <small>${esc(CUR_AR[curC] || curC)}</small></div>
              <div class="inv2-sub"><span>المدفوع</span><b class="num">${money(k.paid, curC)}</b></div>
              <div class="inv2-sub"><span>الباقي</span><b class="num">${money(k.due, curC)}</b></div>
            </div>
          </div>

          <div class="inv2-foot">
            ${d.terms ? `<p><b>شروط الإلغاء:</b> ${esc(d.terms)}</p>` : ''}
            ${d.footer ? `<p>${esc(d.footer)}</p>` : ''}
            <p class="inv2-thanks">شكرًا لتعاملك مع ${esc(b.name)}.</p>
            <p class="inv2-by">فاتورة صادرة من سهلهالي — نظام الحجوزات · sahlahaly.com</p>
          </div>
      </div>`;

    const iss = $('issue');
    if (iss) iss.addEventListener('click', async () => {
      iss.disabled = true;
      d = await api('book_console_invoice', { p_slug: state.slug, p_booking: bookingId, p_issue: true });
      draw();
    });
    $('print').addEventListener('click', () => window.print());
  };
  draw();
}

/* ---------- init ---------- */

$('go-login').addEventListener('click', () => {
  const back = location.origin + location.pathname;
  location.href = `${AUTH}/authorize?provider=google&redirect_to=${encodeURIComponent(back)}`;
});
$('logout').addEventListener('click', () => { localStorage.removeItem(SKEY); location.href = location.pathname; });
window.addEventListener('hashchange', setRoute);
boot();
