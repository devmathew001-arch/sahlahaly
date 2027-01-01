/* Sahlahaly booking — the public page a business shares with its customers.
   Everything it reads or writes goes through the api_booking_* functions. */

const API = 'https://jnyyjbezwmmliosktxsa.supabase.co/rest/v1/rpc';
const KEY = 'sb_publishable_CmWy0qDoU250H_OjFwJJjw_uMQDqF6J';

const $ = (id) => document.getElementById(id);
const CUR_AR = { EGP: 'ج.م', SAR: 'ر.س', AED: 'د.إ', USD: 'دولار', KWD: 'د.ك', QAR: 'ر.ق' };
const money = (n, cur) => new Intl.NumberFormat('ar-EG-u-nu-latn', { maximumFractionDigits: 2 }).format(Number(n || 0)) + ' ' + (CUR_AR[cur] || cur || 'ج.م');
const AR_DAYS = ['الأحد', 'الاتنين', 'التلاتا', 'الأربعا', 'الخميس', 'الجمعة', 'السبت'];
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

const state = {
  slug: '', biz: null, service: null, date: null, slot: null,
  method: null, booking: null, days: [], card: null, payCard: false
};

async function call(fn, body) {
  const r = await fetch(`${API}/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json', 'Content-Profile': 'public', Accept: 'application/json' },
    body: JSON.stringify(body || {})
  });
  if (!r.ok) throw new Error('net ' + r.status);
  return r.json();
}

function fail(msg) { const e = $('form-err'); e.textContent = msg; e.hidden = false; }
function clearFail() { $('form-err').hidden = true; }

function step(n) {
  document.querySelectorAll('#steps li').forEach((li) => {
    const s = Number(li.dataset.step);
    li.classList.toggle('on', s === n);
    li.classList.toggle('done', s < n);
  });
}

function show(panel) {
  ['panel-service', 'panel-time', 'panel-form', 'panel-done', 'panel-mine'].forEach((p) => { $(p).hidden = p !== panel; });
}

/* ---------- boot ---------- */

function slugFromUrl() {
  const q = new URLSearchParams(location.search).get('b');
  if (q) return q;
  const m = location.pathname.match(/\/book\/([^/]+)\/?$/);
  return m ? decodeURIComponent(m[1]) : '';
}

async function boot() {
  fillTimes();
  const pf = $('p-file'); if (pf) pf.addEventListener('change', fileChosen);
  state.slug = slugFromUrl();
  drawGlow();
  if (!state.slug) { $('biz-name').textContent = 'مفيش صفحة حجز هنا'; $('biz-meta').textContent = 'افتح لينك الحجز اللي البيزنس باعته لك.'; $('services').innerHTML = ''; return; }
  try {
    const b = await call('api_booking_business', { p_slug: state.slug });
    if (!b) throw new Error('404');
    state.biz = b;
    const brand = String(b.business.brand || '').trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(brand) && !tooLight(brand)) {
      document.documentElement.style.setProperty('--brand', brand);
    }
    document.title = `احجز عند ${b.business.name} — سهلها لي`;
    $('biz-name').textContent = b.business.name;
    const bits = [b.business.city, b.business.address, b.business.phone].filter(Boolean);
    $('biz-meta').textContent = bits.join(' · ');
    if (b.business.logo) { const img = $('biz-logo'); img.src = b.business.logo; img.hidden = false; }
    try { state.card = await call('api_booking_card_available', { p_slug: state.slug }); }
    catch (e) { state.card = { available: false }; }
    renderServices();
    if (b.settings.require_email) $('wrap-email').hidden = false;
    if (!b.settings.allow_notes) $('wrap-notes').hidden = true;
  } catch (e) {
    $('biz-name').textContent = 'الصفحة مش موجودة';
    $('biz-meta').textContent = 'اتأكد من لينك الحجز.';
  }
}

function renderServices() {
  const wrap = $('services');
  const list = state.biz.services || [];
  if (!list.length) { wrap.innerHTML = '<p class="bk-empty">البيزنس لسه مضافش خدمات.</p>'; return; }
  wrap.innerHTML = list.map((s) => `
    <button class="bk-svc" data-id="${s.id}">
      <b>${esc(s.name)}</b>
      <small>${s.min} دقيقة${s.desc ? ' · ' + esc(s.desc) : ''}</small>
      <span class="price">${money(s.price, state.biz.business.currency)}</span>
    </button>`).join('');
  wrap.querySelectorAll('.bk-svc').forEach((el) => {
    el.addEventListener('click', () => {
      state.service = list.find((s) => s.id === el.dataset.id);
      wrap.querySelectorAll('.bk-svc').forEach((x) => x.classList.toggle('on', x === el));
      renderDays();
      show('panel-time');
      step(2);
      $('panel-time').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

function renderDays() {
  const wrap = $('days');
  const today = new Date();
  state.days = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    state.days.push(d);
  }
  wrap.innerHTML = state.days.map((d, i) => {
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const label = i === 0 ? 'النهاردة' : i === 1 ? 'بكرة' : AR_DAYS[d.getDay()];
    return `<button class="bk-day" data-iso="${iso}"><small>${label}</small><b>${d.getDate()}</b><small>${AR_MONTHS[d.getMonth()]}</small></button>`;
  }).join('');
  wrap.querySelectorAll('.bk-day').forEach((el) => el.addEventListener('click', () => {
    wrap.querySelectorAll('.bk-day').forEach((x) => x.classList.toggle('on', x === el));
    state.date = el.dataset.iso;
    state.slot = null;
    loadSlots();
  }));
  wrap.querySelector('.bk-day')?.click();
}

async function loadSlots() {
  const box = $('slots');
  box.innerHTML = '<p class="bk-muted">بنجهّز المواعيد…</p>';
  try {
    const slots = await call('api_booking_slots', { p_slug: state.slug, p_service: state.service.id, p_date: state.date });
    if (!slots || !slots.length) { box.innerHTML = '<p class="bk-empty">مفيش مواعيد فاضية في اليوم ده. جرّب يوم تاني.</p>'; return; }
    box.innerHTML = slots.map((s) => `<button class="bk-slot" data-at="${s.at}">${s.label}</button>`).join('');
    box.querySelectorAll('.bk-slot').forEach((el) => el.addEventListener('click', () => {
      state.slot = slots.find((s) => s.at === el.dataset.at);
      box.querySelectorAll('.bk-slot').forEach((x) => x.classList.toggle('on', x === el));
      openForm();
    }));
  } catch (e) {
    box.innerHTML = '<p class="bk-err">حصلت مشكلة في تحميل المواعيد. جرّب تاني.</p>';
  }
}

function openForm() {
  const s = state.service, d = new Date(state.slot.at);
  $('pick-summary').innerHTML = `<b>${esc(s.name)}</b> · ${money(s.price, state.biz.business.currency)}<br>
    ${AR_DAYS[d.getDay()]} ${d.getDate()} ${AR_MONTHS[d.getMonth()]} · الساعة ${state.slot.label}`;
  const due = dueFor(s);
  if (due > 0) {
    $('pay-box').hidden = false;
    $('pay-lead').textContent = `الحجز ده عليه ${money(due, state.biz.business.currency)} مقدم. اختار طريقة الدفع وهنبعتلك بيانات التحويل بعد الحجز.`;
    const pays = state.biz.pay || [];
    const cardOn = !!(state.card && state.card.available);
    $('pays').innerHTML =
      (cardOn ? `<button class="bk-pay bk-pay-card" data-card="1"><b>الدفع بالكارد</b><small>فيزا / ماستر · عن طريق ${esc(state.card.label)}</small></button>` : '')
      + pays.map((p) => {
        const line = `${p.account || ''}${p.handle ? ' · ' + p.handle : ''}`;
        return `<button class="bk-pay" data-id="${p.id}" title="${esc(line)}"><b>${esc(p.label)}</b><small>${esc(line)}</small></button>`;
      }).join('');
    $('pays').querySelectorAll('.bk-pay').forEach((el) => el.addEventListener('click', () => {
      state.payCard = el.dataset.card === '1';
      state.method = state.payCard ? null : pays.find((p) => p.id === el.dataset.id);
      $('pays').querySelectorAll('.bk-pay').forEach((x) => x.classList.toggle('on', x === el));
      $('pay-lead').textContent = state.payCard
        ? `هتتحول لصفحة ${state.card.label} الآمنة وتدفع ${money(due, state.biz.business.currency)} هناك.`
        : `الحجز ده عليه ${money(due, state.biz.business.currency)} مقدم. اختار طريقة الدفع وهنبعتلك بيانات التحويل بعد الحجز.`;
    }));
  } else {
    $('pay-box').hidden = true;
    state.method = null;
    state.payCard = false;
  }
  show('panel-form');
  step(3);
  $('panel-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function dueFor(s) {
  const price = Number(s.price || 0);
  if (s.mode === 'on_arrival') return 0;
  if (s.mode === 'deposit') return Number(s.deposit || 0) > 0 ? Number(s.deposit) : Math.round(price * 0.3);
  return price;
}

async function submitBooking() {
  clearFail();
  const name = $('f-name').value.trim();
  const phone = $('f-phone').value.trim();
  if (name.length < 2) return fail('اكتب اسمك.');
  if (phone.replace(/\D/g, '').length < 8) return fail('اكتب رقم موبايل صح.');
  const due = dueFor(state.service);
  if (due > 0 && !state.method && !state.payCard) return fail('اختار طريقة الدفع.');
  const btn = $('submit');
  btn.disabled = true; btn.textContent = 'بنحجز…';
  try {
    const res = await call('api_booking_create', {
      p_slug: state.slug, p_service: state.service.id, p_at: state.slot.at,
      p_name: name, p_phone: phone, p_email: $('f-email').value.trim() || null,
      p_notes: $('f-notes').value.trim() || null, p_payment_method: state.method ? state.method.id : null
    });
    if (!res.ok) {
      btn.disabled = false; btn.textContent = 'تأكيد الحجز';
      const map = { taken: 'الموعد ده اتحجز قبلك. اختار موعد تاني.', too_soon: 'الموعد ده قريب جدًا. اختار موعد أبعد.', name: 'اكتب اسمك.', phone: 'اكتب رقم موبايل صح.', service: 'الخدمة مش متاحة.', business: 'الصفحة مش موجودة.' };
      return fail(map[res.error] || 'حصلت مشكلة. جرّب تاني.');
    }
    state.booking = res;
    if (state.payCard && Number(res.due_now) > 0) { await startCard(res, name, phone, due); return; }
    renderDone(res, due, name, phone);
  } catch (e) {
    btn.disabled = false; btn.textContent = 'تأكيد الحجز';
    fail('مشكلة في الاتصال. جرّب تاني.');
  }
}

/* card: the provider's hosted page does the collecting, we only pass the customer there */
async function startCard(res, name, phone, due) {
  const btn = $('submit');
  btn.textContent = 'بنفتح صفحة الدفع…';
  try {
    const st = await call('api_booking_card_start', { p_slug: state.slug, p_reference: res.reference, p_phone: phone });
    if (!st || !st.ok) { return cardFallback(res, name, phone, due, st && st.error); }
    try { localStorage.setItem('bk_card', JSON.stringify({ ref: res.reference, t: st.token, slug: state.slug })); } catch (e) {}
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 800));
      let p;
      try { p = await call('api_booking_card_poll', { p_slug: state.slug, p_token: st.token }); } catch (e) { continue; }
      if (p && p.url) { location.href = p.url; return; }
      if (p && p.ok === false) { return cardFallback(res, name, phone, due, p.error); }
    }
    cardFallback(res, name, phone, due, 'timeout');
  } catch (e) {
    cardFallback(res, name, phone, due, 'net');
  }
}

function cardFallback(res, name, phone, due, why) {
  state.payCard = false;
  const pays = state.biz.pay || [];
  state.method = state.method || pays[0] || null;
  renderDone(res, due, name, phone);
  const note = $('done-note');
  note.textContent = (why === 'no_gateway'
    ? 'الدفع بالكارد مش متاح دلوقتي. '
    : why === 'provider' || why === 'timeout'
      ? 'صفحة الدفع مش راضية تفتح. '
      : 'حصلت مشكلة في الدفع بالكارد. ')
    + 'الحجز محفوظ بكود ' + res.reference + '، وتقدر تحوّل المقدم وتحدّث الإثبات تحت.';
  note.style.color = 'var(--danger, #b91c1c)';
}

function renderDone(res, due, name, phone) {
  show('panel-done');
  step(4);
  $('done-title').textContent = res.status === 'confirmed' ? 'تم تأكيد الحجز' : 'تم استلام طلب الحجز';
  $('done-sub').textContent = res.status === 'confirmed'
    ? 'مكانك محفوظ. هتلاقي كل التفاصيل تحت.'
    : 'البيزنس هيراجع الطلب ويأكدلك. كود الحجز تحت.';
  $('done-code').textContent = res.reference;
  const d = new Date(res.starts_at);
  $('done-rows').innerHTML = `
    <div><span>الخدمة</span><b>${esc(res.service)}</b></div>
    <div><span>الموعد</span><b>${AR_DAYS[d.getDay()]} ${d.getDate()} ${AR_MONTHS[d.getMonth()]} · ${d.toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' })}</b></div>
    <div><span>الإجمالي</span><b>${money(res.total, res.currency)}</b></div>
    ${Number(res.due_now) > 0 ? `<div><span>المقدم المطلوب</span><b>${money(res.due_now, res.currency)}</b></div>` : '<div><span>الدفع</span><b>عند الحضور</b></div>'}`;
  if (Number(res.due_now) > 0 && state.method) {
    $('proof-box').hidden = false;
    $('proof-lead').textContent = `حوّل ${money(res.due_now, res.currency)} على ${state.method.label}${state.method.handle ? ' — ' + state.method.handle : ''}${state.method.account ? ' (' + state.method.account + ')' : ''}، وبعدها ارفع صورة التحويل.`;
    $('p-name').value = name;
    $('p-phone').value = phone;
    fillTransferTime();
  } else {
    $('proof-box').hidden = true;
  }
  $('done-note').textContent = `الإلغاء متاح قبل الموعد بـ ${res.window_hours} ساعة من صفحة حجوزاتي.`;
  $('panel-done').scrollIntoView({ behavior: 'smooth', block: 'start' });
}


/* the transfer time is typed the way people here write it: a date and a clock
   time, latin figures, no browser-locale english anywhere */
function fillTransferTime() {
  const now = new Date();
  const p = (n) => String(n).padStart(2, '0');
  $('p-date').value = `${p(now.getDate())}/${p(now.getMonth() + 1)}/${now.getFullYear()}`;
  const slot = `${p(now.getHours())}:${p(Math.floor(now.getMinutes() / 15) * 15)}`;
  const sel = $('p-time');
  if (![...sel.options].some((o) => o.value === slot)) {
    const o = document.createElement('option'); o.value = slot; o.textContent = slot; sel.appendChild(o);
  }
  sel.value = slot;
}

function readTransferTime() {
  const raw = ($('p-date').value || '').trim().replace(/[-.]/g, '/');
  const m = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!m) return null;
  const day = Number(m[1]), month = Number(m[2]);
  let year = Number(m[3]);
  if (year < 100) year += 2000;
  const t = ($('p-time').value || '00:00').split(':');
  const d = new Date(year, month - 1, day, Number(t[0] || 0), Number(t[1] || 0));
  if (Number.isNaN(d.getTime()) || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return d.toISOString();
}

function fillTimes() {
  const sel = $('p-time');
  if (!sel || sel.options.length) return;
  for (let h = 0; h < 24; h++) {
    for (const mm of ['00', '15', '30', '45']) {
      const v = `${String(h).padStart(2, '0')}:${mm}`;
      const o = document.createElement('option');
      o.value = v; o.textContent = v;
      sel.appendChild(o);
    }
  }
}

function fileChosen() {
  const f = $('p-file').files[0];
  $('p-file-name').textContent = f ? f.name : 'مفيش صورة مختارة';
  $('p-file-name').classList.toggle('picked', !!f);
}

async function sendProof() {
  const err = $('proof-err');
  err.hidden = true;
  const f = $('p-file').files[0];
  if (!f) { err.textContent = 'اختار صورة التحويل.'; err.hidden = false; return; }
  if (f.size > 4 * 1024 * 1024) { err.textContent = 'الصورة كبيرة. خليها أقل من 4 ميجا.'; err.hidden = false; return; }
  const btn = $('proof-send');
  btn.disabled = true; btn.textContent = 'بنرفع…';
  try {
    const b64 = await fileToBase64(f);
    const res = await call('api_booking_proof', {
      p_slug: state.slug, p_code: state.booking.reference, p_phone: $('f-phone').value.trim(),
      p_from_name: $('p-name').value.trim() || null,
      p_from_phone: $('p-phone').value.trim() || null,
      p_transferred_at: readTransferTime(),
      p_mime: f.type || 'image/jpeg', p_b64: b64,
      p_method: state.method ? state.method.id : null
    });
    if (!res.ok) throw new Error(res.error);
    $('proof-box').innerHTML = '<p class="bk-note">وصل إثبات التحويل. البيزنس هيراجعه ويأكد الحجز.</p>';
  } catch (e) {
    btn.disabled = false; btn.textContent = 'ارفع الإثبات';
    err.textContent = 'الرفع مظبطش. جرّب صورة أصغر.';
    err.hidden = false;
  }
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

/* ---------- حجوزاتي ---------- */

function openMine(e) {
  if (e) e.preventDefault();
  show('panel-mine');
  step(0);
  $('panel-mine').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function lookupMine() {
  const err = $('mine-err');
  err.hidden = true;
  const code = $('m-code').value.trim();
  const phone = $('m-phone').value.trim();
  if (!code || !phone) { err.textContent = 'اكتب الكود والموبايل.'; err.hidden = false; return; }
  try {
    const res = await call('api_booking_lookup', { p_slug: state.slug, p_code: code, p_phone: phone });
    if (!res) { $('mine-out').innerHTML = '<p class="bk-err">مفيش حجز بالكود والرقم دول.</p>'; return; }
    const d = new Date(res.starts_at);
    const statusAr = { pending: 'مستني تأكيد البيزنس', confirmed: 'مؤكد', cancelled: 'ملغي', completed: 'خلص', no_show: 'ماحضرش', rejected: 'مرفوض' };
    $('mine-out').innerHTML = `
      <div class="bk-done-rows" style="margin-top:20px">
        <div><span>الحجز</span><b>${esc(res.reference)}</b></div>
        <div><span>الخدمة</span><b>${esc(res.service || '')}</b></div>
        <div><span>الموعد</span><b>${AR_DAYS[d.getDay()]} ${d.getDate()} ${AR_MONTHS[d.getMonth()]} · ${d.toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' })}</b></div>
        <div><span>الحالة</span><b>${statusAr[res.status] || res.status}</b></div>
        <div><span>الإجمالي</span><b>${money(res.total, res.currency)}</b></div>
      </div>
      ${res.can_cancel ? '<button class="bk-btn bk-ghost" id="cancel-btn">إلغاء الحجز</button>' : '<p class="bk-note">الإلغاء بيقفل قبل الموعد بـ ' + res.window_hours + ' ساعة.</p>'}`;
    const cbtn = $('cancel-btn');
    if (cbtn) cbtn.addEventListener('click', async () => {
      cbtn.disabled = true; cbtn.textContent = 'بنلغي…';
      const r = await call('api_booking_cancel', { p_slug: state.slug, p_code: code, p_phone: phone });
      if (r.ok) { $('mine-out').innerHTML = '<p class="bk-note">تم إلغاء الحجز. الكود بقى غير فعّال.</p>'; }
      else { cbtn.disabled = false; cbtn.textContent = 'إلغاء الحجز'; err.textContent = r.error === 'window' ? 'مش متاح إلغاء بعد الموعد المسموح.' : 'مش عرفنا نلغي. كلّم البيزنس.'; err.hidden = false; }
    });
  } catch (e) {
    err.textContent = 'مشكلة في الاتصال. جرّب تاني.'; err.hidden = false;
  }
}

/* ---------- helpers ---------- */


/* a brand colour that disappears on white (a pale cyan, a yellow) would make the
   buttons and price pills unreadable, so those fall back to the site's purple */
function tooLight(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.72;
}

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function drawGlow() {
  const c = $('bk-glow');
  if (!c) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
  c.width = w * dpr; c.height = h * dpr;
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  const blob = (x, y, r, col) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  };
  blob(w * 0.78, h * 0.12, Math.max(w, h) * 0.45, 'rgba(56,110,255,.22)');
  blob(w * 0.18, h * 0.55, Math.max(w, h) * 0.35, 'rgba(139,92,246,.14)');
  blob(w * 0.55, h * 0.95, Math.max(w, h) * 0.30, 'rgba(34,197,94,.10)');
}

function start() {
  boot();
  $('submit')?.addEventListener('click', submitBooking);
  $('proof-send')?.addEventListener('click', sendProof);
  $('mine-go')?.addEventListener('click', lookupMine);
  $('mine-link')?.addEventListener('click', openMine);
  $('done-mine')?.addEventListener('click', openMine);
  window.addEventListener('resize', drawGlow);
}

/* this file is loaded after the page is parsed, so DOMContentLoaded may have
   already fired; wait for it only when the document is still loading */
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
