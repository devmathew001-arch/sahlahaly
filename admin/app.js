/* ==========================================================================
   sahlahaly — admin panel
   Sign in, prove you are the owner, then show what the database actually holds.
   Every number on this screen comes from a query. A table that is not there
   shows as not available, and a product this panel cannot reach shows as not
   connected. Nothing here is estimated, and nothing writes to customer data.
   ========================================================================== */

const U = 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co';
const K = 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB';
const GOOGLE_CLIENT_ID = '721404423192-2jle5n9277didqb5soofp6u7ahm2hart.apps.googleusercontent.com';
const SKEY = 'sah.admin.session';
const TZ = 'Africa/Cairo';

const root = document.getElementById('app');
const state = { tok: null, ref: null, exp: 0, user: null, me: null, logged: false,
  route: 'home', panel: null, dash: null,
  users: null, usersAt: 0, usersQ: '', usersBusy: false, usersQueue: false,
  svc: null, svcAt: 0, svcBusy: false, urls: null, urlBusy: false,
  fin: null, finAt: 0, finBusy: false, finQ: '', finStatus: '', open: null,
  priceBusy: null, priceMsg: {},
  site: null, siteAt: 0, siteBusy: false, sys: null, sysAt: 0, sysBusy: false,
  probe: null, probeAt: 0,
  searchQ: '', search: null, searchBusy: false,
  log: null, logAt: 0, logBusy: false, logQ: '', logOut: '',
  adm: null, admAt: 0, admBusy: false, admMsg: {}, set: null };

/* ------------------------------------------------------------- session -- */

function load() {
  try {
    const raw = localStorage.getItem(SKEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    return s && s.tok ? s : null;
  } catch (e) { return null; }
}

function save(tok, ref, exp) {
  state.tok = tok || null;
  state.ref = ref || state.ref || null;
  state.exp = exp || 0;
  try {
    if (tok) localStorage.setItem(SKEY, JSON.stringify({ tok, ref: state.ref, exp: state.exp }));
    else localStorage.removeItem(SKEY);
  } catch (e) { /* private mode */ }
}

function forget() {
  state.tok = null; state.ref = null; state.exp = 0; state.user = null; state.me = null;
  try { localStorage.removeItem(SKEY); } catch (e) {}
}

function adoptHash() {
  const h = String(location.hash || '').replace(/^#/, '');
  if (!h) return null;
  const q = {};
  h.split('&').forEach(kv => {
    const i = kv.indexOf('=');
    if (i > 0) q[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' '));
  });
  if (q.error) {
    history.replaceState(null, '', location.pathname);
    return { error: q.error_description || q.error };
  }
  if (!q.access_token) return null;
  history.replaceState(null, '', location.pathname);
  save(q.access_token, q.refresh_token,
       Date.now() + (Number(q.expires_in || 3600) * 1000));
  return { token: q.access_token };
}

async function refresh() {
  if (!state.ref) return false;
  try {
    const r = await fetch(U + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { apikey: K, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: state.ref })
    });
    if (!r.ok) return false;
    const j = await r.json();
    if (!j || !j.access_token) return false;
    save(j.access_token, j.refresh_token || state.ref,
         Date.now() + (Number(j.expires_in || 3600) * 1000));
    return true;
  } catch (e) { return false; }
}

/* ----------------------------------------------------------------- api -- */

async function api(path, opts = {}, retry = true) {
  if (!state.tok) throw Object.assign(new Error('no-session'), { code: 'no-session' });
  const headers = { apikey: K, Authorization: 'Bearer ' + state.tok };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

  let r;
  try {
    r = await fetch(U + path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
    });
  } catch (e) {
    throw Object.assign(new Error('network'), { code: 'network' });
  }

  if (r.status === 401 && retry && await refresh()) return api(path, opts, false);

  const text = await r.text();
  let body = null;
  if (text) { try { body = JSON.parse(text); } catch (e) { body = text; } }
  if (!r.ok) {
    throw Object.assign(new Error((body && (body.message || body.hint)) || ('http-' + r.status)),
      { status: r.status, body });
  }
  return body;
}

const rpc = (fn, args) => api('/rest/v1/rpc/' + fn, { method: 'POST', body: args || {} });

/* ---------------------------------------------------------------- auth -- */

async function signInWithGoogle(credential) {
  const r = await fetch(U + '/auth/v1/token?grant_type=id_token', {
    method: 'POST',
    headers: { apikey: K, 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider: 'google', id_token: credential })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) return false;
  save(j.access_token, j.refresh_token, Date.now() + (Number(j.expires_in || 3600) * 1000));
  return true;
}

async function sendLink(email) {
  const r = await fetch(U + '/auth/v1/otp?redirect_to=' + encodeURIComponent(location.href.split('#')[0]), {
    method: 'POST',
    headers: { apikey: K, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, create_user: false })
  });
  return r.ok;
}

let gisLoading = false;
function loadGis(cb) {
  if (window.google && google.accounts && google.accounts.id) return cb();
  if (gisLoading) return;
  gisLoading = true;
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client';
  s.async = true; s.defer = true;
  s.onload = cb;
  s.onerror = () => { gisLoading = false; };
  document.head.appendChild(s);
}

/* -------------------------------------------------------------- format -- */

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const nf = new Intl.NumberFormat('en-US');
const money = n => (n == null ? '—' : nf.format(Number(n)) + ' ج.م');
const num = n => (n == null ? '—' : nf.format(Number(n)));

const dtf = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hour12: false
});
function when(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return '—';
  const p = {};
  dtf.formatToParts(d).forEach(x => { p[x.type] = x.value; });
  return p.year + '-' + p.month + '-' + p.day + ' · ' + p.hour + ':' + p.minute;
}

const ROLE = { owner: 'مالك', admin: 'أدمن', support: 'دعم', analyst: 'قراءة فقط' };
/* What this account may do, straight from admin.role_capabilities via admin_boot.
   The server checks the same capability on every call; this only decides what
   is worth showing, so no button here exists without a function behind it. */
function can(c) { return (state.caps || []).indexOf(c) > -1; }
const STATUS = { invited: ['warn', 'مدعو'], active: ['ok', 'مفعّل'], suspended: ['bad', 'موقوف'] };
const PRODUCT = { invites: 'الدعوات', menu: 'المنيو', bookings: 'الحجوزات', teachers: 'مواقع المدرسين' };

function pill(kind, label) {
  return '<span class="pill ' + kind + '">' + esc(label) + '</span>';
}

/* ---------------------------------------------------------------- gate -- */

function gateView(message, tone) {
  root.innerHTML =
    '<div class="gate">' +
      '<div class="gate-card">' +
        '<div class="gate-mark"><img src="../assets/logo-256.png" alt="" />سهلها لي</div>' +
        '<h1>لوحة الإدارة</h1>' +
        '<p class="sub">دخول المالك. جوجل أو لينك على الإيميل، مفيش كلمة سر بتتكتب هنا.</p>' +
        '<div class="gsi-host" id="gsi"></div>' +
        '<p class="gsi-hint" id="gsi-hint">لو زرار جوجل مش ظاهر، استخدم اللينك تحت.</p>' +
        '<div class="or">أو</div>' +
        '<label for="em">إيميل المالك</label>' +
        '<input id="em" type="email" inputmode="email" autocomplete="email" placeholder="name@example.com" />' +
        '<button class="btn" id="go">ابعتلي لينك الدخول</button>' +
        '<p class="note ' + (tone || '') + '" id="note"' + (message ? '' : ' hidden') + '>' + esc(message || '') + '</p>' +
      '</div>' +
      '<p class="gate-foot">سهلها لي · لوحة الإدارة</p>' +
    '</div>';

  const input = document.getElementById('em');
  const btn = document.getElementById('go');
  const note = document.getElementById('note');

  async function send() {
    const email = (input.value || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      note.hidden = false; note.className = 'note bad'; note.textContent = 'اكتب إيميل صح.';
      return;
    }
    btn.disabled = true; btn.textContent = 'بيبعت…';
    const ok = await sendLink(email).catch(() => false);
    btn.disabled = false; btn.textContent = 'ابعتلي لينك الدخول';
    note.hidden = false;
    if (ok) {
      note.className = 'note ok';
      note.textContent = 'بعتنا لينك على ' + email + '. افتحه من نفس المتصفح.';
    } else {
      note.className = 'note bad';
      note.textContent = 'اللينك مامشيش. جرّب تاني.';
    }
  }

  btn.addEventListener('click', send);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });

  loadGis(() => {
    const host = document.getElementById('gsi');
    if (!host || !window.google || !google.accounts || !google.accounts.id) return;
    google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: async res => {
        const ok = res && res.credential && await signInWithGoogle(res.credential).catch(() => false);
        if (ok) { enter(); return; }
        note.hidden = false; note.className = 'note bad';
        note.textContent = 'الدخول بجوجل مامشيش. جرّب اللينك.';
      },
      ux_mode: 'popup', auto_select: false, prompt: 'select_account'
    });
    host.innerHTML = '';
    google.accounts.id.renderButton(host, {
      theme: 'outline', size: 'large', shape: 'pill',
      text: 'continue_with', locale: 'ar', width: 320
    });
    if (host.querySelector('iframe, div[role=button]')) {
      const hint = document.getElementById('gsi-hint');
      if (hint) hint.hidden = true;
    }
  });
}

function deniedView(reason) {
  const text = reason === 'not_admin'
    ? 'الحساب ده مش على قائمة الإدارة.'
    : 'مش عارف أتحقق من صلاحيتك دلوقتي.';
  root.innerHTML =
    '<div class="gate">' +
      '<div class="gate-card">' +
        '<div class="gate-mark"><img src="../assets/logo-256.png" alt="" />سهلها لي</div>' +
        '<h1>مش مسموح</h1>' +
        '<p class="sub">' + esc(text) + '</p>' +
        '<button class="btn ghost" id="out">تسجيل خروج</button>' +
      '</div>' +
    '</div>';
  document.getElementById('out').addEventListener('click', signOut);
}

async function signOut() {
  await fetch(U + '/auth/v1/logout', {
    method: 'POST', headers: { apikey: K, Authorization: 'Bearer ' + state.tok }
  }).catch(() => {});
  forget(); gateView();
}

/* ----------------------------------------------------------- dashboard -- */

function statTile(label, value, caption, tone) {
  return '<div class="tile' + (tone ? ' ' + tone : '') + '">' +
    '<div class="tile-l">' + esc(label) + '</div>' +
    '<div class="tile-n">' + esc(value) + '</div>' +
    '<div class="tile-c">' + esc(caption) + '</div>' +
  '</div>';
}

function bars(days) {
  const list = Array.isArray(days) ? days : [];
  if (!list.length) return '';
  const max = Math.max(1, ...list.map(d => Number(d.views || 0)));
  const cols = list.map(d => {
    const v = Number(d.views || 0);
    const h = v === 0 ? 2 : Math.max(6, Math.round((v / max) * 100));
    const day = String(d.day || '').slice(8, 10);
    return '<div class="col" title="' + esc(d.day + ': ' + v) + '">' +
      '<div class="colbar" style="height:' + h + '%"><i></i></div>' +
      '<div class="colday">' + esc(day) + '</div>' +
    '</div>';
  }).join('');
  return '<div class="bars">' + cols + '</div>';
}

function dashboardCards(dash) {
  if (!dash) {
    return '<div class="card">' +
      '<h2>الأرقام مش متاحة دلوقتي</h2>' +
      '<p class="cap">دالة الأرقام لسه ماتنشرتش على السيرفر. الصفحة دي هتشتغل لوحدها أول ما تتضاف، ومفيش أرقام وهمية في المكان ده.</p>' +
    '</div>';
  }

  const m = dash.money || {};
  const s = dash.subs || {};
  const o = dash.orders || {};
  const site = dash.site || {};
  const t = dash.teachers || {};

  const ordersRows = (o.last || []).length
    ? (o.last || []).map(r =>
        '<div class="row">' +
          '<div class="main">' +
            '<div class="t">' + esc(PRODUCT[r.system] || r.system) + ' · ' + esc(r.plan || '—') + '</div>' +
            '<div class="d">' + esc(when(r.at)) + ' · ' + esc(num(r.amount)) + ' ج.م</div>' +
          '</div>' +
          '<div class="v">' + orderPill(r.status) + '</div>' +
        '</div>').join('')
    : '<div class="empty">مفيش طلبات لسه.</div>';

  const bpList = Object.keys(s.by_product || {}).map(k => ({ k: k, n: Number(s.by_product[k] || 0) }))
    .sort((a, b) => b.n - a.n);
  const bp = bpList.map(x => esc(PRODUCT[x.k] || x.k) + ' ' + esc(num(x.n))).join(' · ');

  const subsRows = [
    ['نشط', s.active], ['تجربة', s.trialing],
    ['متأخر', s.past_due], ['موقوف', s.canceled]
  ].map(([label, n]) =>
    '<div class="row"><div class="main"><div class="t">' + esc(label) + '</div></div>' +
    '<div class="v mono">' + esc(num(n)) + '</div></div>').join('');

  const prodRows = (dash.products || []).map(p => {
    const live = p.status === 'live';
    return '<div class="row">' +
      '<div class="main">' +
        '<div class="t">' + esc(p.label) + '</div>' +
        '<div class="d">' + esc(p.note || '') + '</div>' +
      '</div>' +
      '<div class="v">' + (live ? pill('ok', 'بيانات حقيقية') : pill('warn', 'Not Connected')) + '</div>' +
    '</div>';
  }).join('');

  return '' +
    '<div class="statgrid">' +
      statTile('المحصّل', money(m.paid_total), num(m.paid_count) + ' دفعة مقبولة', 'hero') +
      statTile('مستني تأكيد', money(m.pending_total), num(m.pending_count) + ' دفعة محتاجة مراجعة') +
      statTile('الشهر ده', money(m.month_total), 'من أول الشهر لحد دلوقتي') +
      statTile('آخر 7 أيام', money(m.week_total), 'اللي دخل في أسبوع') +
    '</div>' +

    '<div class="split">' +
      '<div class="card">' +
        '<h2>الزيارات</h2>' +
        '<p class="cap">من جدول page_views، من غير كوكيز ولا طرف ثالث. آخر 14 يوم.</p>' +
        bars(dash.views_daily) +
        '<div class="mini">' +
          '<div><b>' + esc(num(site.views_today)) + '</b><span>النهارده</span></div>' +
          '<div><b>' + esc(num(site.views_7d)) + '</b><span>7 أيام</span></div>' +
          '<div><b>' + esc(num(site.views_30d)) + '</b><span>30 يوم</span></div>' +
          '<div><b>' + esc(num(site.visitors_7d)) + '</b><span>زائر مختلف</span></div>' +
        '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h2>الطلبات</h2>' +
        '<p class="cap">' + esc(num(o.total)) + ' طلب، منهم ' + esc(num(o.awaiting_payment)) +
          ' مستني دفع بقيمة ' + esc(money(o.value_pending)) + '.</p>' +
        '<div class="list">' + ordersRows + '</div>' +
      '</div>' +
    '</div>' +

    '<div class="split">' +
      '<div class="card">' +
        '<h2>الاشتراكات</h2>' +
        '<p class="cap">' + esc(num(s.total)) + ' اشتراك في القاعدة. الحالة زي ما هي متسجلة.' +
          (bp ? ' التقسيم: ' + bp + '.' : '') + '</p>' +
        '<p class="cap">الصفوف دي مش اشتراكات مدفوعة. كل مدرس جديد، وكل منيو أو حجوزات بيتفتح، بيتولّد له صف تجريبي 7 أيام أوتوماتيك من قاعدة البيانات، ومحدش بيبقى مفعّل غير لما تقبل دفعه في الكونسول.</p>' +
        '<div class="list">' + subsRows + '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h2>المدرسين</h2>' +
        '<p class="cap">أعداد من قاعدة المنصة، مفيش تقديرات.</p>' +
        '<div class="list">' +
          '<div class="row"><div class="main"><div class="t">المدرسين</div></div>' +
            '<div class="v mono">' + (t.count == null ? 'مش متاح' : esc(num(t.count))) + '</div></div>' +
          '<div class="row"><div class="main"><div class="t">الطلاب</div></div>' +
            '<div class="v mono">' + (t.students == null ? 'مش متاح' : esc(num(t.students))) + '</div></div>' +
        '</div>' +
      '</div>' +
    '</div>' +

    '<div class="card">' +
      '<h2>المنتجات</h2>' +
      '<p class="cap">اللي في المشروع التاني بيظهر Not Connected، لأن اللوحة مفيهاش مفتاح ليه ومش هتاخد واحد في المتصفح.</p>' +
      '<div class="list">' + prodRows + '</div>' +
    '</div>';
}

function orderPill(status) {
  const map = {
    awaiting_payment: ['warn', 'مستني دفع'],
    paid: ['ok', 'مدفوع'],
    approved: ['ok', 'مقبول'],
    rejected: ['bad', 'مرفوض']
  };
  const m = map[status] || ['warn', status || '—'];
  return pill(m[0], m[1]);
}

/* --------------------------------------------------------------- panel -- */

function dashboardPage(data, dash) {
  const me = state.me;
  const admins = (data && data.admins) || [];
  const audit = (data && data.audit) || [];

  const adminRows = admins.map(a => {
    const st = STATUS[a.status] || ['warn', a.status];
    return '<div class="row">' +
      '<div class="main">' +
        '<div class="t">' + esc(a.name || a.email) + '</div>' +
        '<div class="d mono">' + esc(a.email) + '</div>' +
      '</div>' +
      '<div class="v">' + pill(st[0], st[1]) + '</div>' +
    '</div>';
  }).join('');

  const auditRows = audit.length
    ? audit.map(e => {
        const st = e.outcome === 'ok' ? ['ok', 'تمام'] : (e.outcome === 'denied' ? ['bad', 'مرفوض'] : ['warn', 'خطأ']);
        const extra = e.summary && Object.keys(e.summary).length
          ? ' · <span class="mono">' + esc(JSON.stringify(e.summary)) + '</span>' : '';
        return '<div class="row">' +
          '<div class="main">' +
            '<div class="t">' + esc(e.action) + '</div>' +
            '<div class="d">' + esc(when(e.at)) + ' · ' + esc(e.actor || '—') + extra + '</div>' +
          '</div>' +
          '<div class="v">' + pill(st[0], st[1]) + '</div>' +
        '</div>';
      }).join('')
    : '<div class="empty">مفيش حركة مسجلة لسه.</div>';

  return '<div class="page">' +
      dashboardCards(dash) +

      '<div class="card">' +
        '<h2>المشرفين</h2>' +
        '<p class="cap">' + admins.length + ' على القائمة. مفيش إضافة من الشاشة في المرحلة دي، وده مقصود.</p>' +
        '<div class="list">' + adminRows + '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h2>سجل النشاط</h2>' +
        '<p class="cap">آخر 50 حركة. السجل بيتكتب من السيرفر، ومفيش شاشة بتقدر تعدّل فيه.</p>' +
        '<div class="list">' + auditRows + '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h2>اللي جاي</h2>' +
        '<p class="cap">مفيش حاجة من دول مبنية لسه، ومفيش أرقام وهمية بتتنطق.</p>' +
        '<ul class="soon">' +
        '</ul>' +
      '</div>' +

      '<p class="foot">قراءة فقط على بيانات العملاء · كل إجراء على عميل أو طلب أو سعر بيفضل في لوحة المالك<br />' +
        'آخر تحديث للأرقام: ' + esc(dash ? when(dash.generated_at) : '—') + '</p>' +
    '</div>';
}

/* ---------------------------------------------------------------- shell -- */

const NAV = [
  { id: 'home',     label: 'النظرة العامة', cap: 'dashboard.read' },
  { id: 'users',    label: 'المستخدمين',    cap: 'users.read' },
  { id: 'services', label: 'الخدمات',       cap: 'services.read' },
  { id: 'finance',  label: 'المالية',       cap: 'finance.read' },
  { id: 'site',     label: 'الموقع',        cap: 'cms.read' },
  { id: 'system',   label: 'النظام',        cap: 'health.read' },
  { id: 'log',      label: 'السجل',         cap: 'audit.read' },
  { id: 'admin',    label: 'الإدارة',       cap: 'admins.read' }
];

function shell(panel, dash) {
  state.panel = panel;
  state.dash = dash;
  const me = state.me;
  const nav = NAV.filter(n => can(n.cap));
  if (!nav.some(n => n.id === state.route)) state.route = nav.length ? nav[0].id : 'home';
  root.innerHTML =
    '<div class="shell">' +
      '<div class="top">' +
        '<div class="brand"><img src="../assets/logo-256.png" alt="" />لوحة الإدارة</div>' +
        '<div class="who">' +
          '<span class="name">' + esc(me.name || me.email) + '</span>' +
          '<span class="mail">' + esc(me.email) + '</span>' +
          pill('ok', ROLE[me.role] || me.role) +
          '<button class="btn ghost" id="out">خروج</button>' +
        '</div>' +
      '</div>' +
      '<nav class="navtabs">' +
        nav.map(n => '<button class="navtab' + (state.route === n.id ? ' on' : '') +
          '" data-route="' + n.id + '">' + esc(n.label) + '</button>').join('') +
      '</nav>' +
      '<div class="gsearch">' +
        '<input id="gq" type="search" placeholder="دوّر في كل حاجة: اسم، رقم، إيميل، أو رقم مرجعي" autocomplete="off" spellcheck="false" />' +
      '</div>' +
      '<div id="pane"></div>' +
    '</div>';
  document.getElementById('out').addEventListener('click', signOut);
  const gq = document.getElementById('gq');
  if (gq) {
    gq.value = state.searchQ || '';
    let gt = null;
    gq.addEventListener('input', () => {
      clearTimeout(gt);
      const v = gq.value.trim();
      gt = setTimeout(() => { if (v.length >= 2) runSearch(v); }, 450);
    });
    gq.addEventListener('keydown', e => {
      if (e.key === 'Enter') { clearTimeout(gt); runSearch(gq.value); }
    });
  }
  root.querySelectorAll('[data-route]').forEach(b => b.addEventListener('click', () => go(b.dataset.route)));
  renderPane();
  revealTab();
}

function go(route) {
  if (state.route === route) return;
  state.route = route;
  root.querySelectorAll('[data-route]').forEach(b => b.classList.toggle('on', b.dataset.route === route));
  renderPane();
  revealTab();
}

/* on a phone the tab bar scrolls sideways: keep the open tab in view */
function revealTab() {
  const on = root.querySelector('.navtab.on');
  if (on && on.scrollIntoView) {
    try { on.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) {}
  }
}

function renderPane() {
  const pane = document.getElementById('pane');
  if (!pane) return;
  if (state.route === 'users') { pane.innerHTML = usersPage(); usersWire(); }
  else if (state.route === 'services') { pane.innerHTML = servicesPage(); servicesWire(); }
  else if (state.route === 'finance') { pane.innerHTML = financePage(); financeWire(); }
  else if (state.route === 'site') { pane.innerHTML = sitePage(); siteWire(); }
  else if (state.route === 'system') { pane.innerHTML = systemPage(); systemWire(); }
  else if (state.route === 'log') { pane.innerHTML = logPage(); logWire(); }
  else if (state.route === 'admin') { pane.innerHTML = adminPage(); adminWire(); }
  else if (state.route === 'search') {
    pane.innerHTML = searchPage();
    pane.querySelectorAll('[data-go]').forEach(el => el.addEventListener('click', () => jumpTo(el.dataset.go)));
  }
  else pane.innerHTML = dashboardPage(state.panel || {}, state.dash);
}

/* ----------------------------------------------------------------- users -- */

const SYSNAME = { owner: 'مالك', teacher: 'مدرس', student: 'طالب', invites: 'دعوات' };

function sysLabel(list) {
  return (list || []).map(s => SYSNAME[s] || s).join(' · ');
}

function usersPage() {
  return '<div class="card">' +
      '<h2>المستخدمين</h2>' +
      '<p class="cap">كل حساب في الأنظمة اللي اللوحة بتشوفها، ومتجمّع تحت الشخص اللي وراه. قراءة فقط: مفيش تعديل ولا حذف من هنا، ومفيش صف بيتولّد من نفسه.</p>' +
      '<div class="searchbar">' +
        '<input id="uq" type="search" placeholder="دوّر باسم، رقم موبايل، أو إيميل" value="' + esc(state.usersQ) + '" autocomplete="off" spellcheck="false" />' +
      '</div>' +
    '</div>' +
    '<div id="ucounts"></div>' +
    '<div id="plist"></div>';
}

function usersWire() {
  const inp = document.getElementById('uq');
  if (inp) {
    let t = null;
    inp.addEventListener('input', () => {
      const v = inp.value.trim();
      clearTimeout(t);
      t = setTimeout(() => {
        if (v === state.usersQ) return;
        state.usersQ = v;
        loadUsers(true);
      }, 350);
    });
  }
  const pl = document.getElementById('plist');
  if (pl && !pl.dataset.wired) {
    pl.dataset.wired = '1';
    pl.addEventListener('click', e => {
      const b = e.target.closest('[data-more]');
      if (b) loadUsers(false);
    });
  }
  const stale = state.usersAt && (Date.now() - state.usersAt > 60000);
  if ((!state.users || stale) && !state.usersBusy) loadUsers(true);
  else renderUsers();
}

async function loadUsers(reset) {
  if (state.usersBusy) { state.usersQueue = true; return; }
  state.usersBusy = true;
  const off = reset ? 0 : ((state.users && state.users.people) ? state.users.people.length : 0);
  try {
    const d = await rpc('admin_users', { p_q: state.usersQ || null, p_limit: 50, p_offset: off });
    if (d && d.ok === false) state.users = { error: d.error || 'error' };
    else if (d) {
      state.users = (reset || !state.users || !state.users.people)
        ? d
        : Object.assign({}, d, { people: state.users.people.concat(d.people || []) });
    }
  } catch (e) {
    state.users = { error: (e && e.message) || 'network' };
  }
  state.usersBusy = false;
  if (state.users && !state.users.error) state.usersAt = Date.now();
  renderUsers();
  if (state.usersQueue) { state.usersQueue = false; loadUsers(true); }
}

function renderUsers() {
  const c = document.getElementById('ucounts');
  const l = document.getElementById('plist');
  if (!c || !l) return;
  const d = state.users;

  if (!d) {
    c.innerHTML = '';
    l.innerHTML = '<div class="card"><div class="empty">بنجيب الحسابات…</div></div>';
    return;
  }
  if (d.error) {
    c.innerHTML = '';
    l.innerHTML = '<div class="card"><div class="empty">مش قادر أقرا الحسابات دلوقتي.' +
      '<br /><span class="mono tiny">' + esc(d.error) + '</span></div></div>';
    return;
  }

  const k = d.counts || {};
  c.innerHTML = '<div class="statgrid six">' +
    statTile('أشخاص', num(d.total_people), 'بعد ما اتجمّعوا', '') +
    statTile('حسابات', num(d.total_identities), 'كل دخول لوحده', '') +
    statTile('مدرسين', num(k.teachers), 'لهم صفحة على المنصة', '') +
    statTile('طلبة', num(k.students), 'دخول بالرقم وكلمة سر', '') +
    statTile('دعوات', num(k.invites), 'حساب دعوات', '') +
    statTile('من غير ملف', num(k.unlinked), 'داخل ومفيش له صف', 'warn') +
  '</div>';

  const people = d.people || [];
  const rows = people.map(p => {
    const accts = p.accounts_json || [];
    const name = (accts.map(a => a.name).filter(Boolean)[0]) || p.pkey;
    const chips = [];
    if (p.any_owner) chips.push(pill('accent', 'مالك'));
    if (p.any_teacher) chips.push(pill('ok', 'مدرس'));
    if (p.any_student) chips.push(pill('warn', 'طالب'));
    if (p.any_invites) chips.push(pill('ghost', 'دعوات'));
    if (accts.some(a => a.provider === 'google')) chips.push(pill('ghost', 'جوجل'));

    const bits = [];
    if (p.pkey && p.pkey !== name) bits.push('<span class="mono">' + esc(p.pkey) + '</span>');
    bits.push(p.last_seen ? 'آخر دخول ' + esc(when(p.last_seen)) : 'لسه ما دخلش');
    if (p.accounts > 1) bits.push('<b class="multi">' + p.accounts + ' حسابات</b>');

    const inner = p.accounts > 1
      ? '<div class="accts">' + accts.map(a =>
          '<div class="acct">' +
            '<span class="mono">' + esc(a.email || a.phone || '—') + '</span>' +
            '<span class="tiny">' + esc(sysLabel(a.systems) || '—') +
              (a.confirmed ? '' : ' · مش متأكد') + '</span>' +
          '</div>').join('') + '</div>'
      : '';

    return '<div class="person">' +
      '<div class="prow">' +
        '<div class="pname">' + esc(name) + '</div>' +
        '<div class="chips">' + chips.join('') + '</div>' +
      '</div>' +
      '<div class="pmeta">' + bits.join(' · ') + '</div>' +
      inner +
    '</div>';
  }).join('');

  const nc = (d.not_connected || []).map(x =>
    '<div class="row"><div class="main"><div class="t">' + esc(x.label) + '</div>' +
    '<div class="d">' + esc(x.reason) + '</div></div>' +
    '<div class="v">' + pill('warn', 'Not Connected') + '</div></div>').join('');

  l.innerHTML =
    '<div class="card">' +
      '<h2>الأشخاص</h2>' +
      '<p class="cap">' + num(d.total_people) + ' شخص' +
        (d.query ? ' على «' + esc(d.query) + '»' : '') + '. ' +
        (d.multi ? num(d.multi) + ' منهم لهم أكتر من حساب.' : 'محدش فيهم له أكتر من حساب.') +
      '</p>' +
      '<div class="list people">' +
        (rows || '<div class="empty">مفيش حد على الكلمة دي.</div>') +
      '</div>' +
      (people.length < d.total_people
        ? '<button class="btn ghost more" data-more>هات كمان</button>' : '') +
    '</div>' +
    '<div class="card">' +
      '<h2>الأنظمة اللي مش متوصلة</h2>' +
      '<p class="cap">حساباتها موجودة، بس مش في القاعدة اللي اللوحة بتقرا منها.</p>' +
      '<div class="list">' + (nc || '<div class="empty">كل الأنظمة متوصلة.</div>') + '</div>' +
    '</div>' +
    '<p class="foot">من auth.users وملفات المدرسين والطلبة · اتقرأ ' + esc(when(d.generated_at)) + '</p>';
}

/* -------------------------------------------------------------- services -- */

const URLS = [
  { key: 'home',     path: '/',               label: 'الموقع' },
  { key: 'buy',      path: '/buy',            label: 'صفحة الشراء' },
  { key: 'prices',   path: '/prices',         label: 'الأسعار' },
  { key: 'start',    path: '/start',          label: 'تسجيل عميل جديد' },
  { key: 'invite',   path: '/invite',         label: 'الدعوات' },
  { key: 'teachers', path: '/teachers/',      label: 'نظام المدرسين' },
  { key: 'tapp',     path: '/teachers/app',   label: 'تطبيق المدرسين' },
  { key: 'menuapp',  path: '/menu/app',       label: 'لوحة المطعم' },
  { key: 'dmenu',    path: '/digital-menu/',  label: 'المنيو الإلكتروني' },
  { key: 'tsites',   path: '/teacher-sites/', label: 'مواقع المدرسين' },
  { key: 'demo',     path: '/demo/',          label: 'الديمو' },
  { key: 'support',  path: '/support',        label: 'الدعم' },
  { key: 'contact',  path: '/contact',        label: 'اتصل بنا' },
  { key: 'owners',   path: '/owners/',        label: 'كونسول المالك' },
  { key: 'admin',    path: '/admin/',         label: 'لوحة الإدارة' }
];

function servicesPage() {
  return '<div class="card">' +
      '<h2>الخدمات</h2>' +
      '<p class="cap">الأسعار اللي تحت من جدول plans نفسه اللي الموقع والكونسول بيقروا منه. مفيش تعديل من هنا: تغيير السعر بيفضل في كونسول المالك.</p>' +
    '</div>' +
    '<div id="svc"></div>' +
    '<div class="card">' +
      '<h2>الروابط</h2>' +
      '<p class="cap">الفحص بيتم من المتصفح بتاعك دلوقتي، مش من سيرفر: كل رابط بيتفتح ويتقاس كود الرد وزمنه. مفيش نسبة تشغيل متخزنة ولا تاريخ قديم.</p>' +
      '<div class="row-actions">' +
        '<button class="btn" id="probe">افحص الروابط دلوقتي</button>' +
        '<span class="tiny" id="probeat"></span>' +
      '</div>' +
      '<div id="urls"></div>' +
    '</div>' +
    '<div id="dom"></div>';
}

function servicesWire() {
  const b = document.getElementById('probe');
  if (b) b.addEventListener('click', probeUrls);
  renderUrls();
  const stale = state.svcAt && (Date.now() - state.svcAt > 60000);
  if ((!state.svc || stale) && !state.svcBusy) loadServices();
  else renderServices();
}

async function loadServices() {
  if (state.svcBusy) return;
  state.svcBusy = true;
  try {
    const d = await rpc('admin_services');
    state.svc = (d && d.ok === false) ? { error: d.error || 'error' } : d;
  } catch (e) {
    state.svc = { error: (e && e.message) || 'network' };
  }
  state.svcBusy = false;
  if (state.svc && !state.svc.error) state.svcAt = Date.now();
  renderServices();
}

function planLine(p) {
  const per = p.billing === 'month' ? ' / شهر' : ' مرة واحدة';
  return '<div class="pline">' +
    '<span class="pn">' + esc(p.name || p.id) + (p.active ? '' : ' · متوقف') + '</span>' +
    '<span class="pv">' + esc(money(Number(p.price))) + per + '</span>' +
  '</div>';
}

function renderServices() {
  const host = document.getElementById('svc');
  const dom = document.getElementById('dom');
  if (!host || !dom) return;
  const d = state.svc;

  if (!d) { host.innerHTML = '<div class="card"><div class="empty">بنجيب الخدمات…</div></div>'; dom.innerHTML = ''; return; }
  if (d.error) {
    host.innerHTML = '<div class="card"><div class="empty">مش قادر أقرا الخدمات دلوقتي.' +
      '<br /><span class="mono tiny">' + esc(d.error) + '</span></div></div>';
    dom.innerHTML = '';
    return;
  }

  const plans = d.plans || [];
  const subs = d.subs || {};

  host.innerHTML = '<div class="split">' + (d.products || []).map(p => {
    const mine = plans.filter(x => x.product === p.key);
    const s = subs[p.key] || {};
    const rows = mine.length
      ? mine.map(planLine).join('')
      : '<div class="empty">مفيش باقات مسجلة للنظام ده.</div>';
    const subsLine = s.total
      ? esc(num(s.total)) + ' اشتراك · تجريبي ' + esc(num(s.trialing)) + ' · مفعّل ' + esc(num(s.active)) +
        ' · متأخر ' + esc(num(s.past_due)) + ' · موقوف ' + esc(num(s.canceled))
      : 'مفيش اشتراكات مسجلة للنظام ده.';
    return '<div class="card prod' + (p.connected ? '' : ' off') + '">' +
      '<div class="cardhead"><h2>' + esc(PRODUCT[p.key] || p.label) + '</h2>' +
        (p.connected ? pill('ok', 'بيانات حقيقية') : pill('warn', 'Not Connected')) + '</div>' +
      '<p class="cap">' + esc(p.note) + ' · الدخول: ' + esc(p.signin) + '</p>' +
      '<div class="list">' + rows + '</div>' +
      '<p class="subsline">' + subsLine + '</p>' +
      '<p class="cap"><a class="plain" href="' + esc(p.entry) + '" target="_blank" rel="noopener">افتح ' + esc(p.entry) + '</a></p>' +
    '</div>';
  }).join('') + '</div>';

  const dm = d.domain || {};
  const probe = state.urls || {};
  const server = (probe.rows || []).filter(r => r.key === 'home')[0];
  const tls = server && server.status ? 'HTTPS · ' + esc(String(server.status)) : 'لسه ما اتفحصش';
  const hostRow = server && server.server ? esc(server.server) : 'لسه ما اتفحصش';

  dom.innerHTML = '<div class="card">' +
      '<h2>النطاق</h2>' +
      '<p class="cap">' + esc(dm.host || '—') + ' · المسجل والـ DNS محتاجين مفتاح Hostinger، واللوحة مش هتاخده في المتصفح.</p>' +
      '<div class="list">' +
        '<div class="row"><div class="main"><div class="t">المسجل والـ DNS</div>' +
          '<div class="d">' + esc(dm.registrar && dm.registrar.note || '') + '</div></div>' +
          '<div class="v">' + pill('warn', 'Not Connected') + '</div></div>' +
        '<div class="row"><div class="main"><div class="t">الشهادة</div>' +
          '<div class="d">بتتأكد من المتصفح مع فحص الروابط</div></div>' +
          '<div class="v mono">' + tls + '</div></div>' +
        '<div class="row"><div class="main"><div class="t">الاستضافة</div>' +
          '<div class="d">من هيدر السيرفر وقت الفحص</div></div>' +
          '<div class="v mono">' + hostRow + '</div></div>' +
      '</div>' +
    '</div>';
}

function urlPill(r) {
  if (!r.status) return pill('bad', 'مقدرتش');
  if (r.status >= 200 && r.status < 300) return pill('ok', String(r.status));
  if (r.status >= 300 && r.status < 400) return pill('warn', String(r.status));
  return pill('bad', String(r.status));
}

function renderUrls() {
  const box = document.getElementById('urls');
  const at = document.getElementById('probeat');
  if (!box) return;
  const u = state.urls;
  if (at) at.textContent = u ? 'آخر فحص ' + when(u.at) : 'لسه ما اتعملش فحص';

  if (!u) {
    box.innerHTML = '<div class="empty">اضغط الزرار فوق، وهيفتح كل رابط ويرجع كود الرد بتاعه.</div>';
    return;
  }
  box.innerHTML = '<div class="list">' + u.rows.map(r =>
    '<div class="urlline">' +
      '<div class="ul"><div class="t">' + esc(r.label) + '</div>' +
        '<div class="up mono">' + esc(r.path) + (r.err ? ' · ' + esc(r.err) : '') + '</div></div>' +
      '<div class="um">' + r.ms + 'ms</div>' +
      urlPill(r) +
    '</div>').join('') + '</div>' +
    '<p class="cap">الروابط المحمية زي /owners/ و/admin/ بترجع صفحة الدخول، فالـ 200 معناها إن الصفحة موجودة مش إنك داخل.</p>';
}

async function probeUrls() {
  if (state.urlBusy) return;
  state.urlBusy = true;
  const btn = document.getElementById('probe');
  if (btn) { btn.disabled = true; btn.textContent = 'بيفحص…'; }
  const rows = await Promise.all(URLS.map(async u => {
    const t0 = performance.now();
    try {
      const r = await fetch(u.path + (u.path.indexOf('?') > -1 ? '&' : '?') + '_=' + Date.now(),
        { method: 'GET', cache: 'no-store', credentials: 'omit' });
      return { key: u.key, path: u.path, label: u.label, status: r.status,
               ms: Math.round(performance.now() - t0),
               server: r.headers.get('server') || '', type: r.headers.get('content-type') || '' };
    } catch (e) {
      return { key: u.key, path: u.path, label: u.label, status: 0,
               ms: Math.round(performance.now() - t0), err: String((e && e.message) || e) };
    }
  }));
  state.urls = { at: new Date().toISOString(), rows: rows };
  state.urlBusy = false;
  if (btn) { btn.disabled = false; btn.textContent = 'افحص الروابط دلوقتي'; }
  renderUrls();
  renderServices();
}

/* --------------------------------------------------------------- finance -- */

const PAY_STATUS = {
  pending:  ['warn', 'مستني تأكيد'],
  paid:     ['ok', 'مدفوع'],
  rejected: ['bad', 'مرفوض'],
  refunded: ['ghost', 'مرتجع']
};
const METHOD = { transfer: 'تحويل', card: 'كارت' };
const PAY_FILTERS = [
  ['', 'الكل'], ['pending', 'مستني'], ['paid', 'مدفوع'],
  ['rejected', 'مرفوض'], ['refunded', 'مرتجع']
];

function financePage() {
  return '<div class="card">' +
      '<h2>المالية</h2>' +
      '<p class="cap">كل دفعة في القاعدة: طريقتها، مبلغها، حالتها، والنظام اللي هي له. الشاشة دي بتعرض بس - قبول التحويل مكانه الوحيد كونسول المالك، عشان الدفعة ما تتقبلش مرتين من شاشتين.</p>' +
      '<p class="cap"><a class="plain" href="../owners/" target="_blank" rel="noopener">افتح كونسول المالك</a></p>' +
    '</div>' +
    '<div id="fintiles"></div>' +
    '<div class="card">' +
      '<div class="cardhead"><h2>المدفوعات</h2><span class="tiny" id="fincount"></span></div>' +
      '<div class="searchbar">' +
        '<input id="fq" type="search" placeholder="دوّر باسم، رقم، إيميل، أو رقم مرجعي" value="' + esc(state.finQ) + '" autocomplete="off" spellcheck="false" />' +
      '</div>' +
      '<div class="chips filters">' + PAY_FILTERS.map(f =>
        '<button class="chipbtn' + (state.finStatus === f[0] ? ' on' : '') +
        '" data-st="' + f[0] + '">' + esc(f[1]) + '</button>').join('') + '</div>' +
      '<div id="finlist"></div>' +
    '</div>' +
    '<div id="prices"></div>';
}

function financeWire() {
  const inp = document.getElementById('fq');
  if (inp) {
    let t = null;
    inp.addEventListener('input', () => {
      const v = inp.value.trim();
      clearTimeout(t);
      t = setTimeout(() => {
        if (v === state.finQ) return;
        state.finQ = v;
        loadFinance(true);
      }, 350);
    });
  }
  const box = document.getElementById('finlist');
  if (box && !box.dataset.wired) {
    box.dataset.wired = '1';
    box.addEventListener('click', e => {
      const more = e.target.closest('[data-more]');
      if (more) { loadFinance(false); return; }
      const pr = e.target.closest('[data-proof]');
      if (pr) { e.stopPropagation(); openProof(pr.dataset.proof, pr); return; }
      const row = e.target.closest('[data-pay]');
      if (row) {
        const id = row.dataset.pay;
        state.open = state.open === id ? null : id;
        renderFinance();
      }
    });
  }
  const fl = document.querySelector('.chips.filters');
  if (fl && !fl.dataset.wired) {
    fl.dataset.wired = '1';
    fl.addEventListener('click', e => {
      const b = e.target.closest('[data-st]');
      if (!b) return;
      const st = b.dataset.st;
      if (st === state.finStatus) return;
      state.finStatus = st;
      fl.querySelectorAll('[data-st]').forEach(x => x.classList.toggle('on', x.dataset.st === st));
      loadFinance(true);
    });
  }
  const pr = document.getElementById('prices');
  if (pr && !pr.dataset.wired) {
    pr.dataset.wired = '1';
    pr.addEventListener('click', e => {
      const b = e.target.closest('[data-save]');
      if (!b) return;
      const id = b.dataset.save;
      const inp2 = document.querySelector('[data-price="' + id + '"]');
      savePrice(id, inp2 ? inp2.value : '');
    });
  }
  const stale = state.finAt && (Date.now() - state.finAt > 60000);
  if ((!state.fin || stale) && !state.finBusy) loadFinance(true);
  else renderFinance();
}

async function loadFinance(reset) {
  if (state.finBusy) return;
  state.finBusy = true;
  const off = reset ? 0 : ((state.fin && state.fin.payments) ? state.fin.payments.length : 0);
  try {
    const d = await rpc('admin_finance', {
      p_q: state.finQ || null,
      p_status: state.finStatus || null,
      p_limit: 50,
      p_offset: off
    });
    if (d && d.ok === false) state.fin = { error: d.error || 'error' };
    else if (d) {
      state.fin = (reset || !state.fin || !state.fin.payments)
        ? d
        : Object.assign({}, d, { payments: state.fin.payments.concat(d.payments || []) });
    }
  } catch (e) {
    state.fin = { error: (e && e.message) || 'network' };
  }
  state.finBusy = false;
  if (state.fin && !state.fin.error) state.finAt = Date.now();
  renderFinance();
}

function payDetail(p) {
  const rows = [
    ['الاسم', p.customer_name || '—'],
    ['الموبايل', p.customer_contact || '—'],
    ['الإيميل', p.customer_email || '—'],
    ['النظام', (PRODUCT[p.product] || p.product || '—') + (p.plan_label ? ' · ' + p.plan_label : '')],
    ['المبلغ', money(Number(p.amount))],
    ['المبلغ المعتمد', p.approved_amount == null ? '—' : money(Number(p.approved_amount))],
    ['الطريقة', METHOD[p.method] || p.method || '—'],
    ['المرجع', p.reference || '—'],
    ['اتعمل', when(p.created_at)],
    ['اتدفع', p.paid_at ? when(p.paid_at) : '—'],
    ['القرار', p.decided_at ? (when(p.decided_at) + (p.decided_by ? ' · ' + p.decided_by : '')) : '—'],
    ['ملاحظة', p.note || '—']
  ].map(r => '<div class="dline"><span class="dk">' + esc(r[0]) + '</span><span class="dv">' + esc(String(r[1])) + '</span></div>').join('');

  const proof = p.proof_path
    ? '<button class="btn ghost" data-proof="' + esc(p.proof_path) + '">افتح الإثبات</button>' +
      (p.proof_uploaded_at ? '<span class="tiny"> اترفع ' + esc(when(p.proof_uploaded_at)) + '</span>' : '')
    : '<span class="tiny">مفيش إثبات مرفوع للدفعة دي.</span>';

  return '<div class="pdetail">' + rows +
    '<div class="dline"><span class="dk">الإثبات</span><span class="dv">' + proof + '</span></div>' +
    '<p class="cap">التعديل على الدفعة نفسها مش من هنا.</p>' +
  '</div>';
}

function renderFinance() {
  const tiles = document.getElementById('fintiles');
  const list = document.getElementById('finlist');
  const prices = document.getElementById('prices');
  if (!tiles || !list || !prices) return;
  const d = state.fin;

  if (!d) {
    tiles.innerHTML = '';
    list.innerHTML = '<div class="empty">بنجيب المدفوعات…</div>';
    prices.innerHTML = '';
    return;
  }
  if (d.error) {
    tiles.innerHTML = '';
    list.innerHTML = '<div class="card"><div class="empty">مش قادر أقرا المدفوعات دلوقتي.' +
      '<br /><span class="mono tiny">' + esc(d.error) + '</span></div></div>';
    prices.innerHTML = '';
    return;
  }

  const t = d.totals || {};
  tiles.innerHTML = '<div class="statgrid">' +
    statTile('المحصّل', money(Number(t.paid_total || 0)), num(t.paid_count) + ' دفعة مقبولة', 'hero') +
    statTile('مستني تأكيد', money(Number(t.pending_total || 0)), num(t.pending_count) + ' دفعة', '') +
    statTile('مرفوض', num(t.rejected_count) + ' دفعة', money(Number(t.rejected_total || 0)), '') +
    statTile('مرتجع', num(t.refunded_count) + ' دفعة', money(Number(t.refunded_total || 0)), '') +
  '</div>';

  const pay = d.payments || [];
  const cnt = document.getElementById('fincount');
  if (cnt) cnt.textContent = num(d.total_rows) + ' دفعة' + (d.query ? ' على «' + d.query + '»' : '');

  list.innerHTML = pay.length ? '<div class="list">' + pay.map(p => {
    const st = PAY_STATUS[p.status] || ['ghost', p.status];
    const open = state.open === p.id;
    return '<div class="pay' + (open ? ' open' : '') + '" data-pay="' + esc(p.id) + '">' +
      '<div class="payrow">' +
        '<div class="pmain">' +
          '<div class="t">' + esc(p.customer_name || p.customer_contact || 'دفعة') +
            ' · ' + esc(money(Number(p.amount))) + '</div>' +
          '<div class="d">' + esc(PRODUCT[p.product] || p.product || '—') +
            (p.plan_label ? ' · ' + esc(p.plan_label) : '') +
            ' · ' + esc(METHOD[p.method] || p.method || '—') +
            ' · ' + esc(when(p.created_at)) + '</div>' +
        '</div>' +
        '<div class="pv">' + pill(st[0], st[1]) + '<span class="caret">' + (open ? '−' : '+') + '</span></div>' +
      '</div>' +
      (open ? payDetail(p) : '') +
    '</div>';
  }).join('') + '</div>' +
    (pay.length < d.total_rows ? '<button class="btn ghost more" data-more>هات كمان</button>' : '')
    : '<div class="empty">مفيش دفعات على الفلتر ده.</div>';

  /* prices */
  const plans = d.plans || [];
  const groups = {};
  plans.forEach(p => { (groups[p.product] = groups[p.product] || []).push(p); });

  prices.innerHTML = '<div class="card">' +
    '<h2>أسعار الباقات</h2>' +
    '<p class="cap">التغيير هنا بيمشي على الموقع وصفحة الشراء على طول. كل تغيير بيتكتب في سجل النشاط: مين، أي باقة، من كام لكام، وامتى.</p>' +
    Object.keys(groups).map(k =>
      '<div class="pgroup">' +
        '<div class="pgrouphead">' + esc(PRODUCT[k] || k) + '</div>' +
        groups[k].map(p => {
          const msg = state.priceMsg[p.id];
          return '<div class="pline price">' +
            '<span class="pn">' + esc(p.name || p.id) + (p.active ? '' : ' · متوقف') + '</span>' +
            '<span class="pctl">' +
              (can('finance.write')
                ? '<input type="number" min="0" step="0.01" inputmode="decimal" value="' + esc(String(Number(p.price))) + '" data-price="' + esc(p.id) + '" />' +
                  '<span class="cur">ج.م' + (p.billing === 'month' ? ' / شهر' : '') + '</span>' +
                  '<button class="btn ghost sm" data-save="' + esc(p.id) + '"' +
                    (state.priceBusy === p.id ? ' disabled' : '') + '>' +
                    (state.priceBusy === p.id ? 'بيحفظ…' : 'حفظ') + '</button>'
                : '<span class="cur">' + esc(num(Number(p.price))) + ' ج.م' + (p.billing === 'month' ? ' / شهر' : '') + '</span>') +
            '</span>' +
            '</div>' +
            (msg ? '<div class="pmsg ' + esc(msg[0]) + '">' + esc(msg[1]) + '</div>' : '');
        }).join('') +
      '</div>').join('') +
    '</div>';
}

async function savePrice(id, value) {
  if (!can('finance.write')) return;
  const n = Number(String(value).replace(/[^0-9.]/g, ''));
  if (!isFinite(n) || n < 0) {
    state.priceMsg[id] = ['bad', 'اكتب سعر صح'];
    renderFinance();
    return;
  }
  state.priceBusy = id;
  delete state.priceMsg[id];
  renderFinance();
  try {
    const r = await rpc('admin_price_set', { p_plan_id: id, p_price: n });
    if (r && r.ok === false) state.priceMsg[id] = ['bad', 'مش اتحفظ: ' + (r.error || 'خطأ')];
    else if (r && r.unchanged) state.priceMsg[id] = ['', 'السعر زي ما هو، مفيش تغيير'];
    else if (r) state.priceMsg[id] = ['ok', 'اتحفظ: من ' + num(Number(r.from)) + ' لـ ' + num(Number(r.to))];
  } catch (e) {
    state.priceMsg[id] = ['bad', 'مش اتحفظ'];
  }
  state.priceBusy = null;
  await loadFinance(true);
}

async function openProof(path, btn) {
  if (!path) return;
  const old = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'بيفتح…';
  try {
    const url = U + '/storage/v1/object/sign/transfer-proofs/' +
      String(path).split('/').map(encodeURIComponent).join('/');
    const r = await fetch(url, {
      method: 'POST',
      headers: { apikey: K, Authorization: 'Bearer ' + state.tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ expiresIn: 300 })
    });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !j.signedURL) throw new Error('no_url');
    window.open(U + j.signedURL, '_blank', 'noopener');
    btn.textContent = old;
    btn.disabled = false;
  } catch (e) {
    btn.textContent = 'الإثبات مش متاح';
    btn.disabled = false;
    setTimeout(() => { btn.textContent = old; }, 2500);
  }
}

/* ------------------------------------------------------------------ site -- */

function settingValue(v) {
  if (v === null || v === undefined) return '<span class="tiny">—</span>';

  if (Array.isArray(v)) {
    const rows = v.map(x => {
      if (typeof x === 'string') {
        return '<div class="dline"><span class="dv mono">' + esc(x) + '</span></div>';
      }
      if (x && typeof x === 'object') {
        const k = x.label || x.name || x.title || x.key || '';
        const u = x.url || x.href || x.link || '';
        if (u) {
          return '<div class="dline"><span class="dk">' + esc(k || '—') + '</span>' +
            '<a class="dv plain mono" href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(u) + '</a></div>';
        }
        return '<div class="dline"><span class="dv mono tiny">' + esc(JSON.stringify(x)) + '</span></div>';
      }
      return '';
    }).join('');
    return rows || '<span class="tiny">—</span>';
  }

  if (typeof v === 'object') {
    const keys = Object.keys(v);
    if (!keys.length) return '<span class="tiny">—</span>';
    return keys.map(k => {
      const x = v[k];
      const val = (x === null || x === undefined) ? '—'
        : (typeof x === 'object') ? JSON.stringify(x)
        : (String(x) === '' ? '(فاضي)' : String(x));
      return '<div class="dline"><span class="dk mono">' + esc(k) + '</span>' +
             '<span class="dv">' + esc(val) + '</span></div>';
    }).join('');
  }
  return '<span class="dv">' + esc(String(v)) + '</span>';
}

function sitePage() {
  return '<div class="card">' +
      '<h2>الموقع</h2>' +
      '<p class="cap">إعدادات الموقع والأسئلة الشائعة زي ما هي في القاعدة دلوقتي. اللوحة بتقرا بس: التعديل مكانه كونسول المالك، عشان ما يبقاش فيه مكانين بيغيّروا نفس الحاجة.</p>' +
      '<p class="cap"><a class="plain" href="../owners/" target="_blank" rel="noopener">افتح كونسول المالك</a></p>' +
    '</div>' +
    '<div id="siteset"></div>' +
    '<div id="sitefaq"></div>';
}

function siteWire() {
  const stale = state.siteAt && (Date.now() - state.siteAt > 60000);
  if ((!state.site || stale) && !state.siteBusy) loadSite();
  else renderSite();
}

async function loadSite() {
  if (state.siteBusy) return;
  state.siteBusy = true;
  try {
    const d = await rpc('admin_site');
    state.site = (d && d.ok === false) ? { error: d.error || 'error' } : d;
  } catch (e) {
    state.site = { error: (e && e.message) || 'network' };
  }
  state.siteBusy = false;
  if (state.site && !state.site.error) state.siteAt = Date.now();
  renderSite();
}

function renderSite() {
  const setBox = document.getElementById('siteset');
  const faqBox = document.getElementById('sitefaq');
  if (!setBox || !faqBox) return;
  const d = state.site;

  if (!d) { setBox.innerHTML = '<div class="card"><div class="empty">بنجيب إعدادات الموقع…</div></div>'; faqBox.innerHTML = ''; return; }
  if (d.error) {
    setBox.innerHTML = '<div class="card"><div class="empty">مش قادر أقرا إعدادات الموقع دلوقتي.' +
      '<br /><span class="mono tiny">' + esc(d.error) + '</span></div></div>';
    faqBox.innerHTML = '';
    return;
  }

  const settings = d.settings || [];
  const c = d.counts || {};

  setBox.innerHTML = '<div class="card">' +
    '<div class="cardhead"><h2>إعدادات الموقع</h2>' +
      '<span class="tiny">' + esc(num(c.settings)) + ' إعداد، ' + esc(num(c.public_settings)) + ' ظاهر للزوار</span></div>' +
    '<div class="list">' + (settings.length ? settings.map(s =>
      '<div class="setting">' +
        '<div class="shead">' +
          '<span class="skey mono">' + esc(s.key) + '</span>' +
          '<span class="schips">' +
            (s.public ? pill('ok', 'ظاهر') : pill('ghost', 'مخفي')) +
            (s.updated_at ? '<span class="tiny">' + esc(when(s.updated_at)) + '</span>' : '') +
          '</span>' +
        '</div>' +
        '<div class="sval">' + settingValue(s.value) + '</div>' +
      '</div>').join('') : '<div class="empty">مفيش إعدادات مسجلة.</div>') + '</div>' +
  '</div>';

  const faqs = d.faqs || [];
  faqBox.innerHTML = '<div class="card">' +
    '<div class="cardhead"><h2>الأسئلة الشائعة</h2>' +
      '<span class="tiny">' + esc(num(c.faqs)) + ' سؤال، ' + esc(num(c.faqs_published)) + ' منشور</span></div>' +
    '<div class="list">' + (faqs.length ? faqs.map(f =>
      '<div class="row"><div class="main">' +
        '<div class="t">' + esc(f.q) + '</div>' +
        '<div class="d">' + esc(String(f.a || '').slice(0, 220)) + (String(f.a || '').length > 220 ? '…' : '') + '</div>' +
      '</div><div class="v">' + (f.published ? pill('ok', 'منشور') : pill('ghost', 'مسودة')) +
        ' <span class="tiny">' + esc(String(f.sort)) + '</span></div></div>').join('')
      : '<div class="empty">مفيش أسئلة مسجلة.</div>') + '</div>' +
  '</div>';
}

/* ---------------------------------------------------------------- system -- */

const INT_STATE = {
  connected: ['ok', 'متوصل'],
  not_connected: ['warn', 'Not Connected'],
  unknown: ['ghost', 'مش متأكد']
};

function systemPage() {
  return '<div class="card">' +
      '<h2>النظام</h2>' +
      '<p class="cap">حالة القاعدة والتكاملات، والأمان مقروء من كتالوج القاعدة نفسها. الشاشة دي بتقرا بس: مفيش سياسة ولا صلاحية بتتغير من هنا.</p>' +
    '</div>' +
    '<div id="systiles"></div>' +
    '<div id="systables"></div>' +
    '<div id="syssec"></div>' +
    '<div id="sysint"></div>' +
    '<div id="sysnc"></div>';
}

async function loadProbe() {
  if (state.probeBusy) return;
  state.probeBusy = true;
  try {
    const d = await rpc('admin_anon_probe');
    state.probe = (d && d.ok === false) ? { error: d.error || 'error' } : d;
  } catch (e) {
    state.probe = { error: (e && e.message) || 'network' };
  }
  state.probeBusy = false;
  if (state.probe && !state.probe.error) state.probeAt = Date.now();
  renderSystem();
}

function probeCard() {
  const p = state.probe;
  if (!p) return '';
  if (p.error || p.ok === false) {
    return '<div class="card"><h2>قياس مفتاح anon</h2><div class="empty">مش قادر أقيسه دلوقتي.' +
      '<br /><span class="mono tiny">' + esc(p.error || '') + '</span></div></div>';
  }
  const rows = p.tables || [];
  const open = rows.filter(r => r.exists && !r.denied);
  return '<div class="card">' +
    '<div class="cardhead"><h2>قياس مفتاح anon</h2>' +
      '<span class="tiny">اتقاس ' + esc(when(p.generated_at)) + '</span></div>' +
    '<p class="cap">الدالة بتتحول لدور anon جوه القاعدة، بتطلب عدد الصفوف من كل جدول، وبترجع الدور زي ما كان. النتيجة اللي تحت قياس فعلي مش وصف لسياسة.</p>' +
    '<div class="list">' + rows.map(r => {
      const v = !r.exists ? pill('ghost', 'مش موجود')
        : r.denied ? pill('ok', 'مرفوض')
        : pill('warn', 'مقروء ' + num(r.rows) + ' صف');
      return '<div class="row"><div class="main"><div class="t mono">' + esc(r.table) + '</div></div>' +
        '<div class="v">' + v + '</div></div>';
    }).join('') + '</div>' +
    (open.length
      ? '<p class="cap bad">مفتاح anon بيقدر يقرا: ' + open.map(r => esc(r.table) + ' ' + esc(num(r.rows))).join('، ') + '</p>'
      : '') +
  '</div>';
}

function systemWire() {
  if (!state.probe && !state.probeBusy) loadProbe();
  const stale = state.sysAt && (Date.now() - state.sysAt > 60000);
  if ((!state.sys || stale) && !state.sysBusy) loadSystem();
  else renderSystem();
}

async function loadSystem() {
  if (state.sysBusy) return;
  state.sysBusy = true;
  try {
    const d = await rpc('admin_system');
    state.sys = (d && d.ok === false) ? { error: d.error || 'error' } : d;
  } catch (e) {
    state.sys = { error: (e && e.message) || 'network' };
  }
  state.sysBusy = false;
  if (state.sys && !state.sys.error) state.sysAt = Date.now();
  renderSystem();
}

function renderSystem() {
  const tiles = document.getElementById('systiles');
  const tables = document.getElementById('systables');
  const sec = document.getElementById('syssec');
  const ints = document.getElementById('sysint');
  const nc = document.getElementById('sysnc');
  if (!tiles || !tables || !sec || !ints || !nc) return;
  const d = state.sys;

  if (!d) {
    tiles.innerHTML = '';
    tables.innerHTML = '<div class="card"><div class="empty">بقرا حالة النظام…</div></div>';
    sec.innerHTML = ''; ints.innerHTML = ''; nc.innerHTML = '';
    return;
  }
  if (d.error) {
    tiles.innerHTML = '';
    tables.innerHTML = '<div class="card"><div class="empty">مش قادر أقرا حالة النظام.' +
      '<br /><span class="mono tiny">' + esc(d.error) + '</span></div></div>';
    sec.innerHTML = ''; ints.innerHTML = ''; nc.innerHTML = '';
    return;
  }

  const tbl = d.tables || [];
  const present = tbl.filter(t => t.exists).length;
  const rls = d.rls || [];
  const rlsOn = rls.filter(t => t.rls).length;
  const fn = d.definer || [];
  const anon = d.anon_writes || [];
  const a = d.admin || {};

  tiles.innerHTML = '<div class="statgrid">' +
    statTile('جداول موجودة', num(present) + ' / ' + num(tbl.length), 'من الجداول اللي المفروض تكون', '') +
    statTile('RLS شغال', num(rlsOn) + ' / ' + num(rls.length), 'جدول عليه حماية صفوف', rlsOn === rls.length ? 'hero' : 'warn') +
    statTile('دوال security definer', num(fn.length), 'بتشتغل بصلاحية المالك', '') +
    statTile('سجل النشاط', num(a.audit_rows), a.last_audit ? 'آخر حركة ' + when(a.last_audit) : 'لسه فاضي', '') +
  '</div>';

  tables.innerHTML = '<div class="card">' +
    '<div class="cardhead"><h2>الجداول</h2>' +
      '<span class="tiny">إصدار القاعدة ' + esc(d.db && d.db.version || '—') + '</span></div>' +
    '<div class="list">' + tbl.map(t =>
      '<div class="row"><div class="main"><div class="t mono">' + esc(t.name) + '</div></div>' +
      '<div class="v">' + (t.exists
        ? '<span class="mono">' + esc(num(t.rows)) + '</span> صف'
        : pill('bad', 'مش موجود')) + '</div></div>').join('') +
    '</div></div>';

  const noRls = rls.filter(t => !t.rls);
  const anonBad = anon.filter(x => x.insert || x.update || x.delete);

  sec.innerHTML = '<div class="card">' +
    '<h2>الأمان — من كتالوج القاعدة</h2>' +
    '<p class="cap">دي قراءة للحالة اللي القاعدة بتقولها عن نفسها. اللوحة مش بتغيّر سياسة ولا صلاحية.</p>' +
    '<div class="list">' +
      '<div class="row"><div class="main"><div class="t">حماية الصفوف (RLS)</div>' +
        '<div class="d">' + esc(num(rlsOn)) + ' من ' + esc(num(rls.length)) + ' جدول في public</div></div>' +
        '<div class="v">' + (noRls.length ? pill('bad', num(noRls.length) + ' بدون حماية') : pill('ok', 'كلها محمية')) + '</div></div>' +
      (noRls.length ? noRls.map(t => '<div class="row"><div class="main"><div class="d mono">' +
        esc(t.table) + ' · ' + esc(num(t.policies)) + ' سياسة</div></div></div>').join('') : '') +
      '<div class="row"><div class="main"><div class="t">مفتاح anon</div>' +
        '<div class="d">' +
          'مرفوض على الجداول الحساسة: الطلبة، المدفوعات، الاشتراكات، الملاك، المدرسين، الطلبات، الزيارات، الرسائل الجماعية، وفريق الأنشطة. ' +
          'ومقروء على الجداول العامة بس: الباقات، الأسئلة، إعدادات الموقع، دليل الأنشطة، صفحات المدرسين العامة، والتقييمات.' +
          (anon.length ? ' وفيه كتابة على: ' + anon.map(x => esc(x.table)).join('، ') : '') +
        '</div></div>' +
        '<div class="v">' + (anonBad.length ? pill('bad', 'فيه كتابة') : pill('ok', 'الحساس مقفول')) + '</div></div>' +
      '<div class="row"><div class="main"><div class="t">دوال security definer</div>' +
        '<div class="d mono tiny">' + esc(fn.map(f => f.schema + '.' + f.name).join(' · ') || '—') + '</div></div>' +
        '<div class="v">' + pill('ghost', num(fn.length)) + '</div></div>' +
      '<div class="row"><div class="main"><div class="t">المشرفين</div>' +
        '<div class="d">' + esc(num(a.active)) + ' مفعّل · ' + esc(num(a.invited)) + ' مدعو</div></div>' +
        '<div class="v">' + pill(a.active > 0 ? 'ok' : 'warn', num(a.rows) + ' على القائمة') + '</div></div>' +
      '<div class="row"><div class="main"><div class="t">إثباتات التحويل</div>' +
        '<div class="d">باكيت transfer-proofs في التخزين</div></div>' +
        '<div class="v">' + (d.storage && d.storage.proofs_bucket ? pill('ok', 'موجود') : pill('warn', 'Not Connected')) + '</div></div>' +
    '</div></div>';

  sec.innerHTML = sec.innerHTML + probeCard();

  ints.innerHTML = '<div class="card">' +
    '<h2>التكاملات</h2>' +
    '<p class="cap">كل واحد بحالته الحقيقية: متوصل يعني فيه دليل في القاعدة، Not Connected يعني محتاج مفتاح مش موجود هنا.</p>' +
    '<div class="list">' + (d.integrations || []).map(x => {
      const st = INT_STATE[x.state] || ['ghost', x.state];
      return '<div class="row"><div class="main"><div class="t">' + esc(x.label) + '</div>' +
        '<div class="d">' + esc(x.evidence) + '</div></div>' +
        '<div class="v">' + pill(st[0], st[1]) + '</div></div>';
    }).join('') + '</div></div>';

  nc.innerHTML = '<div class="card">' +
    '<h2>مش متاح من هنا</h2>' +
    '<div class="list">' + (d.not_connected || []).map(x =>
      '<div class="row"><div class="main"><div class="t">' + esc(x.label) + '</div>' +
      '<div class="d">' + esc(x.reason) + '</div></div>' +
      '<div class="v">' + pill('warn', 'Not Connected') + '</div></div>').join('') + '</div></div>';
}

/* ---------------------------------------------------------------- search -- */

function searchPage() {
  const d = state.search;
  let body;

  if (!d) {
    body = '<div class="card"><div class="empty">اكتب كلمة فوق وادوس Enter.</div></div>';
  } else if (d.error) {
    body = '<div class="card"><div class="empty">البحث مش شغال دلوقتي.' +
      '<br /><span class="mono tiny">' + esc(d.error) + '</span></div></div>';
  } else if (!d.total) {
    body = '<div class="card"><div class="empty">مفيش حاجة اسمها «' + esc(d.q) + '» في اللي اللوحة بتشوفه.' +
      '<br /><span class="tiny">المنيو والحجوزات في مشروع تاني، فمش داخلين في البحث.</span></div></div>';
  } else {
    body = (d.groups || []).filter(g => (g.items || []).length).map(g =>
      '<div class="card">' +
        '<div class="cardhead"><h2>' + esc(g.label) + '</h2>' +
          '<span class="tiny">' + esc(num(g.items.length)) + '</span></div>' +
        '<div class="list">' + g.items.map(it =>
          '<div class="row hit" data-go="' + esc(g.go || '') + '">' +
            '<div class="main">' +
              '<div class="t">' + esc(it.title || '—') + '</div>' +
              '<div class="d">' + esc(it.sub || '') + (it.at ? ' · ' + esc(when(it.at)) : '') + '</div>' +
            '</div>' +
          '</div>').join('') +
        '</div>' +
      '</div>').join('');
  }

  return '<div class="card">' +
      '<h2>البحث</h2>' +
      '<p class="cap">' + (d && d.q
        ? 'نتايج «' + esc(d.q) + '»: ' + esc(num(d.total)) + ' في المستخدمين والمدفوعات والطلبات والاشتراكات والباقات والأسئلة والمشرفين والسجل.'
        : 'بحث واحد في كل حاجة اللوحة بتقراها.') + '</p>' +
    '</div>' + body;
}

function jumpTo(tab) {
  if (!tab) return;
  if (tab === 'users') { state.usersQ = state.searchQ; state.users = null; state.usersAt = 0; }
  else if (tab === 'finance') { state.finQ = state.searchQ; state.fin = null; state.finAt = 0; }
  else if (tab === 'log') { state.logQ = state.searchQ; state.log = null; state.logAt = 0; }
  else if (tab === 'site') { state.site = null; state.siteAt = 0; }
  go(tab);
}

async function runSearch(q) {
  const term = String(q || '').trim();
  if (term.length < 2) { state.search = null; state.searchQ = term; return; }
  state.searchQ = term;
  state.searchBusy = true;
  if (state.route !== 'search') {
    state.route = 'search';
    root.querySelectorAll('[data-route]').forEach(b => b.classList.remove('on'));
  }
  renderPane();
  revealTab();
  try {
    const d = await rpc('admin_search', { p_q: term });
    state.search = (d && d.ok === false) ? { error: d.error || 'error', q: term } : d;
  } catch (e) {
    state.search = { error: (e && e.message) || 'network', q: term };
  }
  state.searchBusy = false;
  if (state.route === 'search') renderPane();
}

/* ------------------------------------------------------------------- log -- */

const OUT_TONE = { ok: ['ok', 'تمام'], denied: ['bad', 'مرفوض'], error: ['warn', 'خطأ'] };

function logPage() {
  return '<div class="card">' +
      '<div class="cardhead"><h2>سجل النشاط</h2><span class="tiny" id="logcount"></span></div>' +
      '<p class="cap">كل حركة اتسجلت من السيرفر: مين، إيه، وامتى. السجل بيتكتب من الدوال نفسها، ومفيش شاشة بتقدر تعدّل فيه أو تمسح منه.</p>' +
      '<div class="searchbar">' +
        '<input id="lq" type="search" placeholder="دوّر في الحركات أو في اللي عملها" value="' + esc(state.logQ) + '" autocomplete="off" spellcheck="false" />' +
      '</div>' +
      '<div class="chips filters">' + [['', 'الكل'], ['ok', 'تمام'], ['denied', 'مرفوض'], ['error', 'خطأ']].map(f =>
        '<button class="chipbtn' + (state.logOut === f[0] ? ' on' : '') + '" data-out="' + f[0] + '">' + esc(f[1]) + '</button>').join('') + '</div>' +
    '</div>' +
    '<div id="logsum"></div>' +
    '<div id="loglist"></div>';
}

function logWire() {
  const inp = document.getElementById('lq');
  if (inp) {
    let t = null;
    inp.addEventListener('input', () => {
      const v = inp.value.trim();
      clearTimeout(t);
      t = setTimeout(() => {
        if (v === state.logQ) return;
        state.logQ = v;
        loadLog(true);
      }, 350);
    });
  }
  const fl = document.querySelector('.chips.filters');
  if (fl && !fl.dataset.wiredLog) {
    fl.dataset.wiredLog = '1';
    fl.addEventListener('click', e => {
      const b = e.target.closest('[data-out]');
      if (!b) return;
      const o = b.dataset.out;
      if (o === state.logOut) return;
      state.logOut = o;
      fl.querySelectorAll('[data-out]').forEach(x => x.classList.toggle('on', x.dataset.out === o));
      loadLog(true);
    });
  }
  const list = document.getElementById('loglist');
  if (list && !list.dataset.wired) {
    list.dataset.wired = '1';
    list.addEventListener('click', e => {
      if (e.target.closest('[data-more]')) loadLog(false);
    });
  }
  const stale = state.logAt && (Date.now() - state.logAt > 60000);
  if ((!state.log || stale) && !state.logBusy) loadLog(true);
  else renderLog();
}

async function loadLog(reset) {
  if (state.logBusy) return;
  state.logBusy = true;
  const off = reset ? 0 : ((state.log && state.log.entries) ? state.log.entries.length : 0);
  try {
    const d = await rpc('admin_audit', {
      p_q: state.logQ || null,
      p_out: state.logOut || null,
      p_limit: 100,
      p_offset: off
    });
    if (d && d.ok === false) state.log = { error: d.error || 'error' };
    else if (d) {
      state.log = (reset || !state.log || !state.log.entries)
        ? d
        : Object.assign({}, d, { entries: state.log.entries.concat(d.entries || []) });
    }
  } catch (e) {
    state.log = { error: (e && e.message) || 'network' };
  }
  state.logBusy = false;
  if (state.log && !state.log.error) state.logAt = Date.now();
  renderLog();
}

function renderLog() {
  const sum = document.getElementById('logsum');
  const list = document.getElementById('loglist');
  if (!sum || !list) return;
  const d = state.log;

  if (!d) { sum.innerHTML = ''; list.innerHTML = '<div class="card"><div class="empty">بجيب السجل…</div></div>'; return; }
  if (d.error) {
    sum.innerHTML = '';
    list.innerHTML = '<div class="card"><div class="empty">مش قادر أقرا السجل.' +
      '<br /><span class="mono tiny">' + esc(d.error) + '</span></div></div>';
    return;
  }

  const cnt = document.getElementById('logcount');
  if (cnt) cnt.textContent = num(d.total) + ' حركة' + (d.query ? ' على «' + d.query + '»' : '');

  const acts = d.by_action || [];
  sum.innerHTML = '<div class="card">' +
    '<div class="cardhead"><h2>أكتر الحركات</h2>' +
      '<span class="tiny">' + Object.keys(d.by_outcome || {}).map(k => esc(k) + ' ' + esc(num(d.by_outcome[k]))).join(' · ') + '</span></div>' +
    '<div class="list">' + (acts.length ? acts.map(a =>
      '<div class="row"><div class="main"><div class="t mono">' + esc(a.action) + '</div></div>' +
      '<div class="v mono">' + esc(num(a.n)) + '</div></div>').join('')
      : '<div class="empty">السجل فاضي.</div>') + '</div></div>';

  const rows = d.entries || [];
  list.innerHTML = '<div class="card">' +
    '<div class="list">' + (rows.length ? rows.map(e => {
      const st = OUT_TONE[e.outcome] || ['ghost', e.outcome];
      const extra = e.summary && Object.keys(e.summary).length
        ? '<span class="mono tiny">' + esc(JSON.stringify(e.summary)) + '</span>' : '';
      return '<div class="row">' +
        '<div class="main"><div class="t mono">' + esc(e.action) + '</div>' +
        '<div class="d">' + esc(when(e.at)) + ' · ' + esc(e.actor_email || '—') + ' ' + extra + '</div></div>' +
        '<div class="v">' + pill(st[0], st[1]) + '</div></div>';
    }).join('') : '<div class="empty">مفيش حركات على الفلتر ده.</div>') + '</div>' +
    (rows.length < d.total ? '<button class="btn ghost more" data-more>هات كمان</button>' : '') +
  '</div>';
}

/* ----------------------------------------------------------------- admins -- */

const ROLE_AR = { owner: 'مالك', admin: 'أدمن', support: 'دعم', analyst: 'قراءة فقط' };
const ASTAT = { invited: ['warn', 'مدعو'], active: ['ok', 'مفعّل'], suspended: ['bad', 'موقوف'] };

function adminPage() {
  return '<div class="card">' +
      '<h2>الإدارة</h2>' +
      '<p class="cap">مين يقدر يفتح اللوحة دي. كل إضافة أو إيقاف أو تغيير دور بيتكتب في سجل النشاط في نفس اللحظة، وآخر مالك مفعّل مستحيل يتوقف أو يتنزّل دوره.</p>' +
      '<p class="cap">اللي هنا بيدخل اللوحة بس. ملكية المنصة نفسها في جدول تاني، ومحدش بياخدها من الشاشة دي.</p>' +
    '</div>' +
    '<div id="admtiles"></div>' +
    '<div id="admlist"></div>' +
    (can('admins.write') ? '<div class="card">' +
      '<h2>أضف مشرف</h2>' +
      '<p class="cap">بيدخل بالحالة «مدعو» لحد ما يسجّل دخول بنفس الإيميل ده، ساعتها الحساب بيتربط بيه.</p>' +
      '<div class="formgrid">' +
        '<input id="ad_email" type="email" inputmode="email" placeholder="name@example.com" autocomplete="off" />' +
        '<input id="ad_name" type="text" placeholder="الاسم (اختياري)" autocomplete="off" />' +
        '<select id="ad_role">' +
          ['support', 'admin', 'analyst'].map(r => '<option value="' + r + '">' + esc(ROLE_AR[r]) + '</option>').join('') +
        '</select>' +
        '<button class="btn" id="ad_go">أضف</button>' +
      '</div>' +
      '<p class="note" id="ad_msg" hidden></p>' +
    '</div>' : '') +
    '<div id="admset"></div>';
}

function adminWire() {
  const list = document.getElementById('admlist');
  if (list && !list.dataset.wired) {
    list.dataset.wired = '1';
    list.addEventListener('click', e => {
      const st = e.target.closest('[data-status]');
      if (st) {
        adminStatus(st.dataset.id, st.dataset.to, st);
        return;
      }
      const rl = e.target.closest('[data-role]');
      if (rl) {
        const sel = document.querySelector('[data-role-sel="' + rl.dataset.role + '"]');
        adminRole(rl.dataset.role, sel ? sel.value : '', rl);
      }
    });
  }
  const go = document.getElementById('ad_go');
  if (go && !go.dataset.wired) {
    go.dataset.wired = '1';
    go.addEventListener('click', addAdmin);
  }
  const stale = state.admAt && (Date.now() - state.admAt > 60000);
  if ((!state.adm || stale) && !state.admBusy) loadAdmins();
  else renderAdmins();
}

async function loadAdmins() {
  if (state.admBusy) return;
  state.admBusy = true;
  try {
    const [a, s] = await Promise.all([rpc('admin_admins'), rpc('admin_settings')]);
    state.adm = (a && a.ok === false) ? { error: a.error || 'error' } : a;
    state.set = (s && s.ok === false) ? { error: s.error || 'error' } : s;
  } catch (e) {
    state.adm = { error: (e && e.message) || 'network' };
  }
  state.admBusy = false;
  if (state.adm && !state.adm.error) state.admAt = Date.now();
  renderAdmins();
}

function renderAdmins() {
  const tiles = document.getElementById('admtiles');
  const list = document.getElementById('admlist');
  const setBox = document.getElementById('admset');
  if (!tiles || !list || !setBox) return;
  const d = state.adm;

  if (!d) {
    tiles.innerHTML = '';
    list.innerHTML = '<div class="card"><div class="empty">بجيب المشرفين…</div></div>';
    setBox.innerHTML = '';
    return;
  }
  if (d.error) {
    tiles.innerHTML = '';
    list.innerHTML = '<div class="card"><div class="empty">مش قادر أقرا المشرفين.' +
      '<br /><span class="mono tiny">' + esc(d.error) + '</span></div></div>';
    setBox.innerHTML = '';
    return;
  }

  const c = d.counts || {};
  tiles.innerHTML = '<div class="statgrid">' +
    statTile('على القائمة', num(c.total), 'حساب مسموح له باللوحة', '') +
    statTile('مفعّل', num(c.active), 'بيدخل فعلاً', 'hero') +
    statTile('مدعو', num(c.invited), 'مستني أول دخول', '') +
    statTile('مالك مفعّل', num(c.owners_active), 'واحد على الأقل دايماً', '') +
  '</div>';

  const admins = d.admins || [];
  const soleOwner = (c.owners_active || 0) <= 1;

  list.innerHTML = '<div class="card">' +
    '<div class="cardhead"><h2>المشرفين</h2><span class="tiny">' + esc(num(c.total)) + '</span></div>' +
    '<div class="list">' + admins.map(a => {
      const st = ASTAT[a.status] || ['ghost', a.status];
      const isSoleOwner = soleOwner && a.role === 'owner' && a.status === 'active';
      const canSuspend = !isSoleOwner && a.status === 'active';
      const canActivate = a.status === 'suspended' && a.bound;
      const ctl = !can('admins.write') ? '' :
        '<div class="actl">' +
          '<select data-role-sel="' + esc(a.id) + '"' + (isSoleOwner ? ' disabled' : '') + '>' +
            ['owner', 'admin', 'support', 'analyst'].map(r =>
              '<option value="' + r + '"' + (a.role === r ? ' selected' : '') + '>' + esc(ROLE_AR[r]) + '</option>').join('') +
          '</select>' +
          '<button class="btn ghost sm" data-role="' + esc(a.id) + '"' + (isSoleOwner ? ' disabled' : '') + '>تغيير الدور</button>' +
          (canSuspend
            ? '<button class="btn ghost sm danger" data-status="' + esc(a.id) + '" data-to="suspended">إيقاف</button>'
            : '') +
          (canActivate
            ? '<button class="btn ghost sm" data-status="' + esc(a.id) + '" data-to="active">تفعيل</button>'
            : '') +
        '</div>';

      const msg = state.admMsg[a.id];
      return '<div class="adm">' +
        '<div class="admrow">' +
          '<div class="main">' +
            '<div class="t">' + esc(a.name || a.email) + (a.me ? ' <span class="tiny">(إنت)</span>' : '') + '</div>' +
            '<div class="d mono">' + esc(a.email) + '</div>' +
            '<div class="d">' + esc(ROLE_AR[a.role] || a.role) +
              (a.last_seen_at ? ' · آخر دخول ' + esc(when(a.last_seen_at)) : ' · لسه ما دخلش') +
              (a.bound ? '' : ' · مش مربوط بحساب') + '</div>' +
          '</div>' +
          '<div class="v">' + pill(st[0], st[1]) + '</div>' +
        '</div>' +
        ctl +
        (isSoleOwner && can('admins.write') ? '<p class="tiny">آخر مالك مفعّل: الإيقاف وتغيير الدور مقفولين عليه.</p>' : '') +
        (msg ? '<p class="pmsg ' + esc(msg[0]) + '">' + esc(msg[1]) + '</p>' : '') +
      '</div>';
    }).join('') + '</div>' +
  '</div>';

  const s = state.set;
  if (!s || s.error) {
    setBox.innerHTML = '<div class="card"><h2>إعدادات المنصة</h2><div class="empty">مش قادر أقراها دلوقتي.</div></div>';
    return;
  }
  const rows = [
    ['العملة', (s.currency || []).join('، ') || '—'],
    ['مدة التجربة', s.trial_days == null ? '—' : num(s.trial_days) + (Number(s.trial_days) === 1 ? ' يوم' : ' أيام')],
    ['المنطقة الزمنية', s.timezone + ' · دلوقتي ' + when(s.now_local)],
    ['حدود السعر', num(s.price_floor) + ' إلى ' + num(s.price_ceiling) + ' ج.م'],
    ['الباقات', num(s.plans_active) + ' مفعّلة من ' + num(s.plans_total) + ' · ' + num(s.products) + ' نظام'],
    ['إعدادات الموقع', num(s.settings_rows) + ' صف · ' + num(s.faq_rows) + ' سؤال']
  ].map(r => '<div class="dline"><span class="dk">' + esc(r[0]) + '</span>' +
    '<span class="dv">' + esc(r[1]) + '</span></div>').join('');

  const nc = (s.not_connected || []).map(x =>
    '<div class="row"><div class="main"><div class="t">' + esc(x.label) + '</div>' +
    '<div class="d">' + esc(x.reason) + '</div></div>' +
    '<div class="v">' + pill('warn', 'Not Connected') + '</div></div>').join('');

  setBox.innerHTML = '<div class="card">' +
    '<h2>إعدادات المنصة</h2>' +
    '<p class="cap">' + esc(s.note || '') + '</p>' +
    '<div class="list">' + rows + '</div>' +
  '</div>' +
  '<div class="card">' +
    '<h2>مش متاح من هنا</h2>' +
    '<div class="list">' + nc + '</div>' +
  '</div>';
}

function admMsg(id, tone, text) {
  state.admMsg[id] = [tone, text];
  renderAdmins();
  setTimeout(() => {
    if (state.admMsg[id] && state.admMsg[id][1] === text) {
      delete state.admMsg[id];
      renderAdmins();
    }
  }, 6000);
}

async function addAdmin() {
  const email = (document.getElementById('ad_email') || {}).value || '';
  const name = (document.getElementById('ad_name') || {}).value || '';
  const role = (document.getElementById('ad_role') || {}).value || 'support';
  const msg = document.getElementById('ad_msg');
  const btn = document.getElementById('ad_go');

  const say = (tone, text) => {
    if (!msg) return;
    msg.hidden = false;
    msg.className = 'note ' + tone;
    msg.textContent = text;
  };

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { say('bad', 'اكتب إيميل صح.'); return; }

  if (btn) { btn.disabled = true; btn.textContent = 'بيضيف…'; }
  try {
    const r = await rpc('admin_admin_add', { p_email: email.trim(), p_name: name.trim() || null, p_role: role });
    if (r && r.ok === false) {
      const why = { bad_email: 'الإيميل مش صح', bad_role: 'الدور مش معروف', exists: 'الإيميل ده على القائمة بالفعل' };
      say('bad', why[r.error] || ('مش اتحفظ: ' + r.error));
    } else if (r) {
      say('ok', 'اتضاف ' + r.email + ' كـ' + (ROLE_AR[r.role] || r.role) + '. هيدخل بعد أول تسجيل دخول بنفس الإيميل.');
      const e = document.getElementById('ad_email'); if (e) e.value = '';
      const n = document.getElementById('ad_name'); if (n) n.value = '';
      await loadAdmins();
    }
  } catch (e) {
    say('bad', 'مش اتحفظ. جرّب تاني.');
  }
  if (btn) { btn.disabled = false; btn.textContent = 'أضف'; }
}

async function adminStatus(id, to, btn) {
  if (btn) { btn.disabled = true; btn.textContent = '…'; }
  try {
    const r = await rpc('admin_admin_status', { p_id: id, p_status: to });
    if (r && r.ok === false) {
      const why = {
        last_owner: 'ده آخر مالك مفعّل، مينفعش يتوقف',
        not_bound: 'الحساب لسه ما دخلش، مفيش حاجة تتفعّل',
        already_bound: 'الحساب مربوط خلاص',
        not_found: 'مش موجود'
      };
      admMsg(id, 'bad', why[r.error] || ('مش اتنفذ: ' + r.error));
    } else {
      admMsg(id, 'ok', to === 'suspended' ? 'اتوقف، ومش هيقدر يفتح اللوحة' : 'اتفعّل تاني');
    }
  } catch (e) {
    admMsg(id, 'bad', 'مش اتنفذ');
  }
  await loadAdmins();
}

async function adminRole(id, role, btn) {
  if (btn) { btn.disabled = true; btn.textContent = '…'; }
  try {
    const r = await rpc('admin_admin_role', { p_id: id, p_role: role });
    if (r && r.ok === false) {
      const why = { last_owner: 'ده آخر مالك مفعّل، مينفعش يتنزّل دوره', bad_role: 'الدور مش معروف', not_found: 'مش موجود' };
      admMsg(id, 'bad', why[r.error] || ('مش اتنفذ: ' + r.error));
    } else {
      admMsg(id, 'ok', 'الدور بقى ' + (ROLE_AR[r.role] || r.role));
    }
  } catch (e) {
    admMsg(id, 'bad', 'مش اتنفذ');
  }
  await loadAdmins();
}

/* ---------------------------------------------------------------- boot -- */

async function enter() {
  if (!state.tok) { gateView(); return; }

  let user = null;
  try {
    user = await api('/auth/v1/user');
  } catch (e) {
    if (e.code === 'network') { gateView('النت قطع. جرّب تاني.', 'bad'); return; }
    forget(); gateView(); return;
  }
  if (!user || !user.id) { forget(); gateView(); return; }
  state.user = { id: user.id, email: user.email };

  let boot;
  try {
    boot = await rpc('admin_boot');
  } catch (e) {
    if (e.status === 401 || e.message === 'no-session') { forget(); gateView('الجلسة خلصت. سجّل دخول تاني.'); return; }
    deniedView('error');
    return;
  }

  if (!boot || !boot.ok) { deniedView(boot && boot.reason); return; }
  state.me = boot;
  state.caps = boot.caps || [];

  let panel = null, dash = null;
  try { panel = await rpc('admin_panel'); } catch (e) { deniedView('error'); return; }
  try { dash = await rpc('admin_dashboard'); } catch (e) { dash = null; }

  shell(panel || {}, dash);

  if (!state.logged) {
    state.logged = true;
    rpc('admin_log', { p_action: 'panel.open', p_summary: { panel: 'dashboard' } }).catch(() => {});
  }
}

function start() {
  const fromHash = adoptHash();
  if (fromHash && fromHash.error) { gateView(fromHash.error, 'bad'); return; }

  const saved = load();
  if (saved) {
    state.tok = saved.tok; state.ref = saved.ref; state.exp = saved.exp || 0;
    enter();
    return;
  }
  gateView();
}

start();
