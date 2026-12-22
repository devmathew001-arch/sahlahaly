/* start.js — the one onboarding path for the systems that did not have one.
   Data, then the plan, then the transfer with its proof, then a request row the
   owner sees in the console. The teachers system keeps its own signup; this page
   sends a teacher visitor there instead of asking the same questions twice. */

const SB_URL = 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co';
const SB_KEY = 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB';

/* the same client the systems use, so the session a customer opens here is the
   one his own dashboard finds when it loads */
/* our own Google OAuth client: the consent popup names sahlahaly.com,
   not the database host, because the origin is our domain */
const GOOGLE_CLIENT_ID = '721404423192-2jle5n9277didqb5soofp6u7ahm2hart.apps.googleusercontent.com';
const sb = (window.supabase && window.supabase.createClient)
  ? window.supabase.createClient(SB_URL, SB_KEY)
  : null;

/* a phone is the identity; Supabase keeps an email under the hood and nobody
   types it */
function phoneEmail(phone) {
  return String(phone || '').replace(/\D/g, '') + '@phone.sahlahaly.app';
}

const SYS = {
  invites: {
    ar: 'دعوات',
    subAr: 'دعوة مناسبة بلينك، ضيوفك يفتحوها من أي موبايل من غير تحميل.',
    fields: [
      { name: 'event_type', ar: 'نوع المناسبة', type: 'select', options: ['زفاف', 'خطوبة', 'عيد ميلاد', 'كريسماس', 'مناسبة تانية'], required: true },
      { name: 'honoree', ar: 'اسم صاحب المناسبة أو العروسين', type: 'text', required: true, min: 3 },
      { name: 'event_date', ar: 'تاريخ المناسبة', type: 'date', required: true },
      { name: 'city', ar: 'المدينة أو القاعة', type: 'text', required: true },
      { name: 'guests', ar: 'عدد الضيوف المتوقع (اختياري)', type: 'number', required: false }
    ]
  },
  menu: {
    ar: 'منيو أونلاين',
    provision: 'menu',
    subAr: 'منيو بالصور والأسعار بلينك واحد، وطلباتك توصل في مكان واحد.',
    fields: [
      { name: 'business', ar: 'اسم المطعم أو الكافيه', type: 'text', required: true, min: 3 },
      { name: 'kind', ar: 'النشاط', type: 'select', options: ['مطعم', 'كافيه', 'حلويات', 'مخبوزات', 'تاني'], required: true },
      { name: 'area', ar: 'المنطقة', type: 'text', required: true },
      { name: 'instagram', ar: 'لينك إنستجرام', type: 'url' },
      { name: 'facebook', ar: 'لينك فيسبوك', type: 'url' },
      { name: 'tiktok', ar: 'لينك تيك توك', type: 'url' },
      { name: 'team_size', ar: 'عدد فريق العمل', type: 'select', options: ['من ١ لـ ٥', 'من ٥ لـ ١٠', 'أكتر من ١٠'], required: true },
      { name: 'expected_orders', ar: 'عدد الطلبات المتوقع في اليوم', type: 'select', options: ['أقل من ٥٠', 'من ٥٠ لـ ٢٠٠', 'من ٢٠٠ لـ ٥٠٠', 'أكتر من ٥٠٠'], required: true },
      { name: 'fulfilment', ar: 'إزاي بتوصّل الطلبات', type: 'checkboxes', required: true, options: [
        { v: 'delivery', ar: 'توصيل' }, { v: 'takeaway', ar: 'تيك أواي' }, { v: 'pickup', ar: 'استلام في المكان' }
      ] },
      { name: 'logo', ar: 'اللوجو', type: 'file' },
      { name: 'cover', ar: 'صورة الغلاف', type: 'file' }
    ]
  },
  bookings: {
    ar: 'حجوزات',
    provision: 'bookings',
    subAr: 'صفحة حجز بلينك، المواعيد بتتظبط لوحدها وكل حجز يوصلك.',
    fields: [
      { name: 'business', ar: 'اسم النشاط', type: 'text', required: true, min: 3 },
      { name: 'kind', ar: 'نوع النشاط', type: 'select', options: ['عيادة', 'صالون', 'مطعم', 'مركز تعليمي', 'تاني'], required: true },
      { name: 'area', ar: 'المنطقة', type: 'text', required: true }
    ]
  }
};

const state = { system: '', step: 1, plans: [], plan: null, data: {}, account: null, accMode: 'signup', payLink: '',
  hw: 'stickers', addons: [], addonRows: [], session: null, gatewayOff: false };

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => Number(n || 0).toLocaleString('ar-EG');

function warn(msg) {
  const el = $('start-warn');
  if (!el) return;
  if (!msg) { el.hidden = true; el.textContent = ''; return; }
  el.hidden = false;
  el.textContent = msg;
}

function payErr(msg) {
  const el = $('pay-err');
  if (!el) return;
  if (!msg) { el.hidden = true; el.textContent = ''; return; }
  el.hidden = false;
  el.textContent = msg;
}

function setStep(n) {
  state.step = n;
  document.querySelectorAll('.start-step').forEach((el) => { el.hidden = Number(el.dataset.step) !== n; });
  document.querySelectorAll('#start-dots span').forEach((el) => {
    const k = Number(el.dataset.step);
    el.classList.toggle('on', k === n);
    el.classList.toggle('done', k < n);
  });
  $('back').hidden = n <= 1;
  $('next').hidden = n === 4 || n === 0;
  /* the plan list only governs the next button while the plan step is showing */
  if (n !== 2) $('next').disabled = false;
  $('send').hidden = n !== 4;
  payErr('');
  const top = document.querySelector('.start-head');
  if (top) top.scrollIntoView({ block: 'start', behavior: 'smooth' });
}


/* field labels and option text in English; the Arabic string stays the stored value */
const EN = {
  "نوع المناسبة": "Event type",
  "اسم صاحب المناسبة أو العروسين": "Whose occasion, or the couple",
  "تاريخ المناسبة": "Event date",
  "المدينة أو القاعة": "City or venue",
  "عدد الضيوف المتوقع (اختياري)": "Expected guests (optional)",
  "اسم المطعم أو الكافيه": "Restaurant or cafe name",
  "النشاط": "Business type",
  "المنطقة": "Area",
  "لينك إنستجرام": "Instagram link",
  "لينك فيسبوك": "Facebook link",
  "لينك تيك توك": "TikTok link",
  "عدد فريق العمل": "Team size",
  "عدد الطلبات المتوقع في اليوم": "Expected orders per day",
  "إزاي بتوصّل الطلبات": "How do you fulfil orders",
  "توصيل": "Delivery",
  "تيك أواي": "Takeaway",
  "استلام في المكان": "Pick up in place",
  "اللوجو": "Logo",
  "صورة الغلاف": "Cover image",
  "اسم النشاط": "Business name",
  "نوع النشاط": "Business type",
  "زفاف": "Wedding",
  "خطوبة": "Engagement",
  "عيد ميلاد": "Birthday",
  "كريسماس": "Christmas",
  "مناسبة تانية": "Other occasion",
  "مطعم": "Restaurant",
  "كافيه": "Cafe",
  "حلويات": "Sweets",
  "مخبوزات": "Bakery",
  "تاني": "Other",
  "من ١ لـ ٥": "1 to 5",
  "من ٥ لـ ١٠": "5 to 10",
  "أكتر من ١٠": "More than 10",
  "أقل من ٥٠": "Under 50",
  "من ٥٠ لـ ٢٠٠": "50 to 200",
  "من ٢٠٠ لـ ٥٠٠": "200 to 500",
  "أكتر من ٥٠٠": "More than 500",
  "عيادة": "Clinic",
  "صالون": "Salon",
  "مركز تعليمي": "Learning centre",
  "دعوة مناسبة بلينك، ضيوفك يفتحوها من أي موبايل من غير تحميل.": "An invitation as a link; your guests open it from any phone, with no download.",
  "منيو بالصور والأسعار بلينك واحد، وطلباتك توصل في مكان واحد.": "A menu with photos and prices in one link, and your orders arrive in one place.",
  "صفحة حجز بلينك، المواعيد بتتظبط لوحدها وكل حجز يوصلك.": "A booking page as a link; the times sort themselves out and every booking reaches you.",
  "اختر صورة": "Choose an image",
  "مفيش صورة مختارة": "No image chosen",
  "مش عارف أبعت الكود دلوقتي. جرّب تاني.": "I could not send the code right now. Try again.",
  "اكتب إيميل صح.": "Write a valid email.",
  "اكتب إيميلك الأول، وبعدها ابعت الكود.": "Type your email first, then send the code.",
  "بعتنالك كود على الإيميل. اكتبه في خانة الكود.": "We sent a code to your email. Type it in the code box.",
  "مش عارف أدخّلك دلوقتي. جرّب تاني.": "I could not sign you in right now. Try again.",
  "الكود ٦ أرقام على الأقل.": "The code is at least 6 digits.",
  "الكود مش مظبوط أو انتهت صلاحيته. اطلب كود جديد.": "That code is wrong or expired. Ask for a new one.",
  "كمّل شروط كلمة السر اللي تحت الخانة.": "Finish the password rules under the field.",
  "اكتب كلمة السر.": "Write your password.",
  "اكتب رقم موبايل صح.": "Write a valid phone number.",
  "الرقم ده عليه حساب بالفعل. اكتب كلمة السر واضغط دخول.": "This number already has an account. Type the password and press sign in.",
  "الرقم أو كلمة السر مش مظبوطين.": "The number or the password is not right.",
  "النت قطع. جرّب تاني.": "The connection dropped. Try again.",
  "استنى ١٠ ثواني وجرّب تاني.": "Wait 10 seconds and try again."
};

function en(ar) { return EN[ar] || ar; }

function bi(ar) { return '<span class="i18n-ar">' + esc(ar) + '</span><span class="i18n-en">' + esc(en(ar)) + '</span>'; }

function paintSelectOptions() {
  const isEn = document.documentElement.lang === 'en';
  document.querySelectorAll('select option[data-ar]').forEach((o) => {
    o.textContent = isEn ? o.getAttribute('data-en') : o.getAttribute('data-ar');
  });
}

function fieldHtml(f) {
  const id = 'f-' + f.name;
  const label = '<label for="' + id + '">' + bi(f.ar) + '</label>';
  let input;
  if (f.type === 'select') {
    input = '<select id="' + id + '" name="' + f.name + '"' + (f.required ? ' required' : '') + '>' +
      '<option value="" data-ar="اختار" data-en="Choose">اختار</option>' +
      f.options.map((o) => '<option value="' + esc(o) + '" data-ar="' + esc(o) + '" data-en="' + esc(en(o)) + '">' + esc(o) + '</option>').join('') +
      '</select>';
  } else if (f.type === 'checkboxes') {
    input = '<div class="check-row" id="' + id + '">' + f.options.map((o) =>
      '<label class="check-pill"><input type="checkbox" name="' + id + '" value="' + esc(o.v) + '" />' +
      '<span>' + bi(o.ar) + '</span></label>').join('') + '</div>' +
      '<div class="pay-rule" id="' + id + '-rule" hidden></div>';
  } else if (f.type === 'file') {
    input = '<div class="file-pick">' +
      '<input class="file-input" id="' + id + '" name="' + f.name + '" type="file" accept="image/png,image/jpeg,image/webp" />' +
      '<label class="file-btn" for="' + id + '">' + bi('اختر صورة') + '</label>' +
      '<span class="file-name" id="' + id + '-name">' + bi('مفيش صورة مختارة') + '</span>' +
      '</div><small class="field-note">PNG أو JPG أو WEBP، أقل من ٤ ميجا.</small>';
  } else {
    input = '<input id="' + id + '" name="' + f.name + '" type="' + (f.type === 'url' ? 'url' : f.type) + '"' +
      (f.type === 'url' ? ' dir="ltr" placeholder="https://"' : '') +
      (f.type === 'number' ? ' inputmode="numeric" min="1"' : '') + (f.required ? ' required' : '') + ' />';
  }
  return '<div class="field-block' + (f.type === 'checkboxes' ? ' field-wide' : '') + '">' + label + input + '</div>';
}

/* the payment rule is a rule, not a line of copy: delivery is cash only for now,
   taking away or picking up in place can be cash or card */
function paymentMethodsFor(picked) {
  const out = [];
  const has = (k) => picked.indexOf(k) > -1;
  if (has('delivery')) out.push('cash');
  if (has('pickup') || has('takeaway')) {
    if (out.indexOf('cash') === -1) out.push('cash');
    out.push('card');
  }
  return out;
}

function paintPayRule() {
  const box = $('f-fulfilment-rule');
  if (!box) return;
  const picked = [...document.querySelectorAll('input[name="f-fulfilment"]:checked')].map((e) => e.value);
  if (!picked.length) { box.hidden = true; box.innerHTML = ''; return; }
  const label = { delivery: 'توصيل', takeaway: 'تيك أواي', pickup: 'استلام في المكان' };
  const pays = { delivery: 'كاش', takeaway: 'كاش أو فيزا', pickup: 'كاش أو فيزا' };
  box.hidden = false;
  box.innerHTML = '<b>الدفع لكل نوع:</b> ' +
    picked.map((k) => label[k] + ' <span class="muted">' + pays[k] + '</span>').join(' · ');
}

function renderFields() {
  const cfg = SYS[state.system];
  const common = [
    { name: 'name', ar: 'الاسم بالكامل', type: 'text', required: true, min: 3 },
    { name: 'phone', ar: 'رقم الموبايل', type: 'tel', required: true },
    { name: 'email', ar: 'الإيميل (اختياري)', type: 'email', required: false }
  ];
  $('fields').innerHTML = (cfg.fields || []).concat(common).map(fieldHtml).join('');
  paintSelectOptions();
  if (!window.__optWatch) {
    window.__optWatch = new MutationObserver(paintSelectOptions);
    window.__optWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }
  document.querySelectorAll('input[name="f-fulfilment"]').forEach((c) => c.addEventListener('change', paintPayRule));
  document.querySelectorAll('#fields input[type="file"]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const out = document.getElementById(inp.id + '-name');
      if (!out) return;
      const f = inp.files && inp.files[0];
      out.textContent = f ? f.name : 'مفيش صورة مختارة';
      out.classList.toggle('on', !!f);
    });
  });
}

function readFields() {
  const out = {};
  let firstBad = null;
  const cfg = SYS[state.system];
  (cfg.fields || []).concat([{ name: 'name', required: true, min: 3 }, { name: 'phone', required: true }]).forEach((f) => {
    if (f.type === 'file') return;
    if (f.type === 'checkboxes') {
      const boxes = [...document.querySelectorAll('input[name="f-' + f.name + '"]')];
      const picked = boxes.filter((b) => b.checked).map((b) => b.value);
      out[f.name] = picked;
      if (f.required && !picked.length && !firstBad) firstBad = boxes[0] || null;
      return;
    }
    const el = document.getElementById('f-' + f.name);
    if (!el) return;
    const v = String(el.value || '').trim();
    out[f.name] = v;
    el.removeAttribute('aria-invalid');
    if (f.required && !v && !firstBad) firstBad = el;
    if (f.min && v && v.length < f.min && !firstBad) firstBad = el;
    if (f.name === 'phone' && v && v.replace(/\D/g, '').length < 8 && !firstBad) firstBad = el;
    if (f.type === 'url' && v && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(v) && !firstBad) firstBad = el;
  });
  const emailEl = document.getElementById('f-email');
  if (emailEl && emailEl.value && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailEl.value) && !firstBad) firstBad = emailEl;
  if (firstBad) {
    if (firstBad.setAttribute) firstBad.setAttribute('aria-invalid', 'true');
    if (firstBad.focus) firstBad.focus();
    warn('راجع الحقول اللي فيها مشكلة، وبعدين كمّل.');
    return null;
  }
  warn('');
  return out;
}

function plansFor(system) {
  if (window.SAH && window.SAH.byProduct) {
    const live = window.SAH.byProduct(system) || [];
    if (live.length) return live;
  }
  return state.plans;
}

function renderPlans() {
  const list = plansFor(state.system);
  const box = $('plans');
  if (!list.length) {
    box.innerHTML = '<p class="start-hint">الباقات مش متاحة دلوقتي. جرّب تاني بعد شوية أو كلّمنا على واتساب.</p>';
    if (state.step === 2) $('next').disabled = true;
    return;
  }
  if (state.step === 2) $('next').disabled = false;
  box.innerHTML = list.map((p) => {
    const id = p.id;
    const label = p.name_ar || p.name || id;
    const price = Number(p.price_egp != null ? p.price_egp : p.price);
    const billing = (p.billing === 'month' || p.billing === 'monthly') ? 'اشتراك شهري' : 'دفعة واحدة';
    const feats = Array.isArray(p.features) ? p.features.filter(Boolean) : [];
    return '<label class="pick-card' + (state.plan === id ? ' on' : '') + '">' +
      '<input type="radio" name="plan" value="' + esc(id) + '"' + (state.plan === id ? ' checked' : '') + ' />' +
      '<b>' + esc(label) + '</b>' +
      '<span class="pick-price">' + money(price) + ' ج.م</span>' +
      '<span class="pick-note">' + esc(billing) + '</span>' +
      (feats.length ? '<ul class="pick-feats">' + feats.map((f) => '<li>' + esc(f) + '</li>').join('') + '</ul>' : '') +
      '</label>';
  }).join('');
  box.querySelectorAll('input[name="plan"]').forEach((r) => {
    r.addEventListener('change', () => {
      state.plan = r.value;
      box.querySelectorAll('.pick-card').forEach((c) => c.classList.toggle('on', c.contains(r) && r.checked));
      paintPlanHint();
    });
  });
  paintPlanHint();
}

function chosenPlan() {
  return plansFor(state.system).find((p) => p.id === state.plan) || null;
}

function paintPlanHint() {
  const p = chosenPlan();
  const hint = $('plan-hint');
  if (!hint) return;
  if (!p) { hint.textContent = 'اختار الباقة اللي تناسبك.'; return; }
  const price = Number(p.price_egp != null ? p.price_egp : p.price);
  const billing = (p.billing === 'month' || p.billing === 'monthly') ? 'في الشهر' : 'مرة واحدة';
  hint.textContent = (p.name_ar || p.name || p.id) + ': ' + money(price) + ' ج.م ' + billing + '.';
}

function bankDetails() {
  const t = (window.SAH && window.SAH.settings && window.SAH.settings.transfer) || null;
  if (!t || (!t.bank_name && !t.account_number && !t.instapay)) return null;
  return t;
}


/* ------------------------------------------------------------ hardware -- */
/* the money is never typed in the browser: the plan price comes from the plans
   row the customer picked, the addon prices come from pay_addons, and the final
   amount is whatever the pay endpoint returns when it opens a session */
const ADDON_FOR = { stickers: 'nfc_card', card: 'nfc_card' };

function planHasTap(plan) {
  if (!plan) return false;
  const feats = Array.isArray(plan.features) ? plan.features.join(' ') : '';
  return /tap|تاتش|nfc/i.test(feats) || /premium/i.test(String(plan.id || ''));
}

function addonPrice(code) {
  const row = (state.addonRows || []).find((a) => a.code === code);
  return row ? Number(row.price_egp) : null;
}

function planPrice(p) {
  return p ? Number(p.price_egp != null ? p.price_egp : p.price) : 0;
}

function previewTotal() {
  const p = chosenPlan();
  const nfc = addonPrice(ADDON_FOR[state.hw]);
  const ship = addonPrice('shipping');
  return planPrice(p) + (nfc == null ? 0 : nfc) + (ship == null ? 0 : ship);
}

function chosenAddons() {
  return [ADDON_FOR[state.hw], 'shipping'];
}

async function loadAddons() {
  try {
    const r = await fetch(SB_URL + '/rest/v1/pay_addons?select=code,name_ar,price_egp,is_active&is_active=eq.true&order=sort', { headers: { apikey: SB_KEY } });
    state.addonRows = r.ok ? (await r.json()) || [] : [];
  } catch (e) { state.addonRows = []; }
}

function renderHardware() {
  const p = chosenPlan();
  const nfc = addonPrice(ADDON_FOR[state.hw]);
  const ship = addonPrice('shipping');
  $('hw-pick').innerHTML = [
    ['stickers', '٥ استيكرات NFC', 'تتلزق على ٥ ترابيزات'],
    ['card', 'كارت واحد', 'NFC كارت للكاشير']
  ].map(([v, title, note]) => `
    <label class="hw-card${state.hw === v ? ' on' : ''}" data-hw="${v}">
      <input type="radio" name="hw" value="${v}"${state.hw === v ? ' checked' : ''}>
      <b>${title}</b><small>${note}</small>
      <span class="hw-price">${nfc == null ? '' : '+' + money(nfc) + ' ج.م'}</span>
    </label>`).join('');
  $('hw-pick').querySelectorAll('[data-hw]').forEach((el) => {
    el.onclick = () => { state.hw = el.dataset.hw; renderHardware(); };
  });
  $('hw-sum').innerHTML =
    `<div class="hw-row"><span>${esc(p ? (p.name_ar || p.id) : '')}</span><b>${money(planPrice(p))} ج.م</b></div>` +
    `<div class="hw-row"><span>الهاردوير · ${state.hw === 'card' ? 'كارت واحد' : '٥ استيكرات'}</span><b>${nfc == null ? '—' : '+' + money(nfc) + ' ج.م'}</b></div>` +
    `<div class="hw-row"><span>الشحن</span><b>${ship == null ? '—' : '+' + money(ship) + ' ج.م'}</b></div>` +
    `<div class="hw-total"><span>الإجمالي</span><b>${money(previewTotal())} ج.م</b></div>` +
    `<div class="hw-fine">المبلغ النهائي بييجي من بوابة الدفع قبل ما تدفع، وممكن يختلف لوحده لو الأرقام دي اتغيرت في الداتابيز.</div>`;
}

/* ---------------------------------------------------------- pay session -- */
async function payCreate() {
  const p = chosenPlan();
  const d = state.data || {};
  if (!p) return { ok: false, error: 'no_plan' };
  try {
    const r = await fetch(SB_URL + '/functions/v1/pay?action=create', {
      method: 'POST',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'platform',
        tenant: '00000000-0000-0000-0000-000000000000',
        purpose: 'plan',
        ref: { plan_id: p.id, addons: chosenAddons() },
        customer: { name: d.name || '', phone: d.phone || '', email: d.email || '' },
        description: (p.name_ar || p.id) + ' — ' + (state.hw === 'card' ? 'كارت NFC' : '٥ استيكرات NFC') + ' + شحن'
      })
    });
    const body = await r.json().catch(() => null);
    if (r.ok && body && body.url) return { ok: true, ...body };
    return { ok: false, status: r.status, error: (body && body.error) || ('HTTP ' + r.status) };
  } catch (e) {
    return { ok: false, error: 'network' };
  }
}

/* where to send a customer who has to arrange payment with the team */
function support() {
  const l = (window.SAH && window.SAH.settings && window.SAH.settings.links) || {};
  const wa = String(l.whatsapp || '201289301046').replace(/\D/g, '') || '201289301046';
  const email = l.email || 'support@sahlahaly.com';
  const local = wa.indexOf('20') === 0 ? '0' + wa.slice(2) : wa;
  return { wa: wa, email: email, local: local };
}

/* No transfer details on file is a normal state, not an error: the pay step
   must never sit blank or dead-end. The order is still filed, the system still
   opens, and the money is arranged with the team on the number and address
   below. Nothing here shows a backend error or an empty field. */
function arrangeBlock() {
  const s = support();
  return '<div class="pay-arrange">' +
    '<b>الدفع بيترتب مع فريق سهلهالي</b>' +
    '<p>مفيش دفع أونلاين متوصل لسه، ومش هنطلب منك تحوّل دلوقتي. اضغط «افتح نظامي»: طلبك بيتسجل باسمك وبالباقة اللي اخترتها، ونظامك بيفتح على طول، وفريق سهلهالي بيكلمك على الرقم اللي كتبته ويظبط معاك الدفع. مفيش فلوس بتتخصم في الخطوة دي.</p>' +
    '<div class="pay-contact">' +
      '<a href="tel:+' + s.wa + '"><span>اتصل بينا</span><b dir="ltr">' + s.local + '</b></a>' +
      '<a href="mailto:' + s.email + '"><span>إيميل</span><b dir="ltr">' + s.email + '</b></a>' +
      '<a href="https://wa.me/' + s.wa + '" target="_blank" rel="noopener"><span>واتساب</span><b>كلّمنا دلوقتي</b></a>' +
    '</div>' +
  '</div>';
}

/* the note field and the refund line only make sense when there is something
   to transfer; with no transfer details the step shows neither */
function payChrome(show) {
  const rh = document.getElementById('refund-hint');
  const rb = document.getElementById('ref-block');
  if (rh) rh.hidden = !show;
  if (rb) rb.hidden = !show;
}

function renderTransfer() {
  const box = $('transfer-box');
  const t = bankDetails();
  const p = chosenPlan();
  const price = previewTotal();

  /* the endpoint prices the purchase; the browser only sends ids. A slow or
     silent endpoint still has to leave a usable step behind it. */
  box.innerHTML = '<p class="start-hint">بنجهز الدفع…</p>';
  let settled = false;
  const slow = setTimeout(() => {
    if (settled) return;
    settled = true;
    state.session = null;
    state.gatewayOff = true;
    paintPay({ ok: false, error: 'slow' });
  }, 12000);
  payCreate().then((res) => {
    if (settled) return;
    settled = true;
    clearTimeout(slow);
    state.session = res.ok ? res : null;
    state.gatewayOff = !res.ok && res.error === 'gateway_off';
    paintPay(res);
  }).catch(() => {
    if (settled) return;
    settled = true;
    clearTimeout(slow);
    state.session = null;
    state.gatewayOff = true;
    paintPay({ ok: false, error: 'network' });
  });
}

function paintPay(res) {
  const box = $('transfer-box');
  const t = bankDetails();
  const p = chosenPlan();
  const price = previewTotal();
  const offBanner = '';

  if (state.session) {
    box.innerHTML = offBanner +
      '<p class="start-hint">الإجمالي من بوابة الدفع: <b>' + money(state.session.amount) + ' ج.م</b>' +
      (state.session.mode ? ' <span class="muted">(' + esc(state.session.mode) + ')</span>' : '') + '</p>' +
      '<p class="start-hint">اضغط «ادفع وافتح نظامي»: بيتفتح لينك الدفع، وطلبك بيتسجل مستني تأكيد الدفع.</p>' +
      '<p class="start-hint"><a class="btn btn-solid" href="' + esc(state.session.url) + '" target="_blank" rel="noopener">افتح لينك الدفع</a></p>';
    $('send').disabled = false;
    $('send').innerHTML = '<span class="i18n-ar">ادفع وافتح نظامي</span><span class="i18n-en">Pay and open my system</span>';
    $('proof-block').hidden = true;
    $('proof').required = false;
    payChrome(true);
    return;
  }
  /* an endpoint that is off or slow falls through to the transfer path below,
     and from there to the arrange block: the customer is never shown a
     backend error code */
  if (state.gatewayOff) {
    /* the transfer path or the arrange block below owns the copy */
  }
  if (state.payLink) {
    box.innerHTML = '<p class="start-hint">الدفع على لينك آمن. اضغط «ادفع وافتح نظامي»: بيتفتح لينك الدفع في تاب جديد، وطلبك بيتسجل عندنا مستني تأكيد الدفع، ونظامك بيفتح على طول في نفس الوقت.</p>' +
      '<p class="start-hint"><a class="btn btn-glass" href="' + esc(state.payLink) + '" target="_blank" rel="noopener">افتح لينك الدفع</a></p>';
    $('send').disabled = false;
    $('send').innerHTML = '<span class="i18n-ar">ادفع وافتح نظامي</span><span class="i18n-en">Pay and open my system</span>';
    $('proof-block').hidden = true;
    $('proof').required = false;
    payChrome(true);
    return;
  }
  if (!t) {
    box.innerHTML = offBanner + arrangeBlock();
    $('send').disabled = false;
    $('send').innerHTML = '<span class="i18n-ar">افتح نظامي</span><span class="i18n-en">Open my system</span>';
    $('proof-block').hidden = true;
    $('proof').required = false;
    payChrome(false);
    return;
  }
  $('send').disabled = false;
  $('send').innerHTML = '<span class="i18n-ar">ابعت الطلب مع إثبات التحويل</span><span class="i18n-en">Send the request with the transfer proof</span>';
  $('proof-block').hidden = false;
  $('proof').required = true;
  payChrome(true);
  const rows = [
    t.bank_name ? ['البنك', t.bank_name] : null,
    t.account_name ? ['اسم الحساب', t.account_name] : null,
    t.account_number ? ['رقم الحساب', t.account_number] : null,
    t.instapay ? ['إنستا باي', t.instapay] : null,
    t.wallet ? ['محفظة', t.wallet] : null
  ].filter(Boolean);
  box.innerHTML = offBanner + '<div class="pay-methods">' + rows.map((r) =>
    '<div class="pay-method"><span>' + esc(r[0]) + '</span><b dir="ltr">' + esc(r[1]) + '</b></div>').join('') + '</div>' +
    '<p class="start-hint">حوّل <b>' + money(price) + ' ج.م</b> على أي وسيلة من دول، وبعدين ارفع صورة التحويل تحت. الطلب بيتسجل مستني موافقة صاحب النظام، وأول ما يتأكد هيتفعّل.</p>';
}

function next() {
  if (state.step === 1) {
    const data = readFields();
    if (!data) return;
    state.data = data;
    setStep(2);
    renderPlans();
    return;
  }
  if (state.step === 2) {
    if (!state.plan) { warn('اختار الباقة الأول.'); return; }
    warn('');
    const p = chosenPlan();
    if (planHasTap(p)) { setStep(3); renderHardware(); }
    else { setStep(4); renderTransfer(); }
    return;
  }
  if (state.step === 3) {
    const addr = ($('hw-addr') && $('hw-addr').value || '').trim();
    if (addr.length < 8) { warn('اكتب عنوان التوصيل بالتفصيل عشان الهاردوير يوصل.'); if ($('hw-addr')) $('hw-addr').focus(); return; }
    warn('');
    setStep(4);
    renderTransfer();
  }
}


function sessionBits() {
  const raw = localStorage.getItem('sb-dgtqkiqvhqjxdbqrgjvp-auth-token');
  try {
    const j = JSON.parse(raw || 'null');
    if (!j) return { token: null, uid: null };
    return {
      token: j.access_token || (j.currentSession && j.currentSession.access_token) || null,
      uid: (j.user && j.user.id) || (j.currentSession && j.currentSession.user && j.currentSession.user.id) || null
    };
  } catch (e) { return { token: null, uid: null }; }
}

/* the logo and the cover go to the venue's own folder, so only its owner can write there */
async function uploadVenueMedia(file, kind) {
  const s = sessionBits();
  if (!s.token || !s.uid || !file) return null;
  if (file.size > 4 * 1024 * 1024) return null;
  if (['image/png', 'image/jpeg', 'image/webp'].indexOf(file.type) === -1) return null;
  const ext = (String(file.name).split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 4) || 'jpg';
  const path = s.uid + '/' + kind + '-' + Date.now().toString(36) + '.' + ext;
  const r = await fetch(SB_URL + '/storage/v1/object/venue-media/' + path, {
    method: 'POST',
    headers: { apikey: SB_KEY, Authorization: 'Bearer ' + s.token, 'Content-Type': file.type, 'x-upsert': 'true' },
    body: file
  });
  if (!r.ok) return null;
  return SB_URL + '/storage/v1/object/public/venue-media/' + path;
}

async function saveVenueProfile(extra) {
  const s = sessionBits();
  if (!s.token) return null;
  const r = await fetch(SB_URL + '/rest/v1/rpc/save_venue_profile', {
    method: 'POST',
    headers: { apikey: SB_KEY, Authorization: 'Bearer ' + s.token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_extra: extra })
  });
  return r.ok ? r.json().catch(() => null) : null;
}

/* the system itself, created as the signed-in customer, on the free first week */
async function provisionSystem(d, plan, system) {
  try {
    const token = sessionBits().token;
    if (!token) return null;

    const fn = system === 'bookings' ? 'provision_bookings' : 'provision_menu_venue';
    const args = system === 'bookings'
      ? { p_name: d.business || d.name, p_plan_id: plan.id, p_country: 'EG', p_contact: d.phone }
      : { p_name: d.business || d.name, p_plan_id: plan.id, p_country: 'EG', p_contact: d.phone, p_kind: d.kind || 'restaurant' };

    const r = await fetch(SB_URL + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(args)
    });
    if (!r.ok) return null;
    const j = await r.json().catch(() => null);
    return j && j.venue_id ? j : null;
  } catch (e) {
    return null;
  }
}

async function send() {
  payErr('');
  const plan = chosenPlan();
  if (!plan) { payErr('اختار الباقة الأول.'); return; }
  const transfer = bankDetails();
  const fileEl = $('proof');
  const file = transfer && fileEl && fileEl.files ? fileEl.files[0] : null;
  if (transfer && !file) { payErr('ارفع صورة التحويل الأول.'); return; }
  if (file && file.size > 8 * 1024 * 1024) { payErr('الصورة كبيرة. خليها أقل من 8 ميجا.'); return; }
  if (file && ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].indexOf(file.type) === -1) {
    payErr('الصورة لازم تكون PNG أو JPG أو WEBP أو PDF.');
    return;
  }
  const btn = $('send');
  btn.disabled = true;
  btn.textContent = 'بيبعث…';

  if (state.payLink) { try { window.open(state.payLink, '_blank', 'noopener'); } catch (e) {} }

  const d = state.data || {};
  const detail = {};
  (SYS[state.system].fields || []).forEach((f) => {
    const v = d[f.name];
    if (!v || (Array.isArray(v) && !v.length)) return;
    detail[f.name] = Array.isArray(v) ? v.join(', ') : v;
  });
  if (Array.isArray(d.fulfilment) && d.fulfilment.length) {
    detail.payment_methods = paymentMethodsFor(d.fulfilment).join(', ');
  }
  detail.notes = (document.getElementById('ref') || {}).value || '';
  if (planHasTap(plan)) {
    detail.hardware = state.hw === 'card' ? 'كارت NFC واحد' : '٥ استيكرات NFC';
    detail.addons = chosenAddons().join(', ');
    detail.address = (document.getElementById('hw-addr') || {}).value || '';
    detail.backup_phone = (document.getElementById('hw-phone2') || {}).value || '';
    detail.total_expected = previewTotal();
    if (state.session && state.session.amount != null) detail.paid_amount = state.session.amount;
  }

  let tok = SB_KEY;
  try {
    const ss = sb && (await sb.auth.getSession());
    const at = ss && ss.data && ss.data.session && ss.data.session.access_token;
    if (at) tok = at;
  } catch (e) { /* no session: the request is filed as a guest */ }

  try {
    const res = await fetch(SB_URL + '/rest/v1/rpc/start_request', {
      method: 'POST',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_system: state.system,
        p_plan_id: plan.id,
        p_name: d.name,
        p_contact: d.phone,
        p_email: d.email || null,
        p_data: detail
      })
    });
    if (!res.ok) {
      const text = await res.text();
      if (text.indexOf('too_many_requests') > -1) { payErr('فيه طلبات كتير بنفس الرقم النهاردة. كلّمنا على واتساب.'); throw new Error('rate'); }
      if (text.indexOf('unknown_plan') > -1) { payErr('الباقة دي مش متاحة دلوقتي. اختار باقة تانية.'); throw new Error('plan'); }
      throw new Error('request ' + res.status);
    }
    const out = await res.json();

    if (file) {
      const up = await fetch(SB_URL + '/storage/v1/object/transfer-proofs/' + out.proof_path, {
        method: 'POST',
        headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': file.type, 'x-upsert': 'false' },
        body: file
      });
      if (!up.ok) throw new Error('upload ' + up.status);

      await fetch(SB_URL + '/rest/v1/rpc/attach_request_proof', {
        method: 'POST',
        headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_request_id: out.request_id })
      }).catch(() => null);
    }

    /* only the menu system lives in this database. bookings is its own system
       with its own database and login, created by the setup wizard, so nothing
       is provisioned here for it — the request and payment rows are the record. */
    const prov = (state.account && SYS[state.system].provision === 'menu')
      ? await provisionSystem(d, plan, 'menu')
      : null;

    if (prov && SYS[state.system].provision === 'menu') {
      const logoEl = document.getElementById('f-logo');
      const coverEl = document.getElementById('f-cover');
      const logo = logoEl && logoEl.files && logoEl.files[0] ? await uploadVenueMedia(logoEl.files[0], 'logo') : null;
      const cover = coverEl && coverEl.files && coverEl.files[0] ? await uploadVenueMedia(coverEl.files[0], 'cover') : null;
      await saveVenueProfile({
        instagram: d.instagram || '', facebook: d.facebook || '', tiktok: d.tiktok || '',
        team_size: d.team_size || '', expected_orders: d.expected_orders || '',
        fulfilment: d.fulfilment || [],
        payment_methods: paymentMethodsFor(d.fulfilment || []),
        logo_url: logo || '', cover_url: cover || ''
      }).catch(() => null);
    }

    const id = String(out.request_id || '').slice(0, 8).toUpperCase();
    $('start-form').hidden = true;
    $('start-dots').hidden = true;
    $('done-head').textContent = file ? 'وصلنا طلبك وإثبات التحويل' : 'وصلنا طلبك';
    $('done-body').innerHTML = 'رقم الطلب <b dir="ltr">' + esc(id) + '</b>، ' +
      esc(out.plan_label || plan.name_ar || '') + ' بمبلغ <b>' + money(out.amount) + ' ج.م</b>. ' +
      (file
        ? 'الطلب مستني موافقة صاحب النظام على التحويل، وأول ما يتقبل هيوصلك تأكيد على ' + esc(d.phone || d.email || '') + '.'
        : 'الدفع بيترتب مع فريق سهلهالي، فمفيش فلوس اتخصمت. طلبك محفوظ، وفريق سهلهالي هيكلمك على ' + esc(d.phone || d.email || '') + ' يظبط معاك الدفع. لو مستعجل: ' + esc(support().local) + ' أو ' + esc(support().email) + '.');
    if (SYS[state.system].provision === 'bookings') {
      /* the booking system is its own app with its own database and login:
         a buyer who just paid creates it in the wizard, which ends by signing
         him into his dashboard. Nothing here pretends a system already exists. */
      $('done-body').innerHTML += '<br><br>خطوة أخيرة: اضبط نظام الحجوزات من المعالج — الخدمات والمواعيد — ' +
        'وهو بيعمل النظام وبيدخلك على لوحتك على طول.';
      $('done-actions').innerHTML =
        '<a class="btn btn-solid" href="/setup">' +
        '<span class="i18n-ar">اضبط نظام الحجوزات</span><span class="i18n-en">Set up my booking system</span></a>' +
        '<a class="btn btn-glass" href="/"><span class="i18n-ar">رجوع للموقع</span><span class="i18n-en">Back to the site</span></a>';
    } else if (prov) {
      const until = prov.trial_ends_at ? new Date(prov.trial_ends_at) : null;
      const when = until ? until.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' }) : '';
      const biz = esc(d.business || '');
      $('done-head').textContent = 'نظامك فتح';
      $('done-body').innerHTML =
        'المنيو بتاع <b>' + biz + '</b> جاهز على لينك <b dir="ltr">' + esc(prov.slug || '') + '</b>. ' +
        'أسبوع مجاني لحد <b>' + esc(when) + '</b>' + (file ? '، وطلب الدفع اللي بعتّه مستني تأكيد التحويل.' : '، والدفع بيترتب مع فريق سهلهالي على الرقم اللي كتبته. لو مستعجل: ' + esc(support().local) + ' أو ' + esc(support().email) + '.') +
        ' من لوحة نظامك تقدر تضيف الأصناف والصور والأسعار وتستقبل الطلبات.';
      $('done-actions').innerHTML =
        '<a class="btn btn-solid" href="/demo/dashboard">' +
        '<span class="i18n-ar">افتح نظامي</span><span class="i18n-en">Open my system</span></a>' +
        '<a class="btn btn-glass" href="/demo/menu?v=' + encodeURIComponent(prov.slug || '') + '">' +
        '<span class="i18n-ar">شوف المنيو</span><span class="i18n-en">See my menu</span></a>' +
        '<a class="btn btn-glass" href="/"><span class="i18n-ar">رجوع للموقع</span><span class="i18n-en">Back to the site</span></a>';
    }
    $('done').hidden = false;
    $('done').scrollIntoView({ block: 'center', behavior: 'smooth' });
  } catch (e) {
    if (!/rate|plan/.test(String(e && e.message))) {
      payErr('مش عارف أبعت الطلب دلوقتي. جرّب تاني، أو كلّمنا على واتساب.');
    }
    btn.disabled = false;
    btn.textContent = 'ابعت الطلب مع إثبات التحويل';
  }
}


/* ------------------------------------------------------------- account -- */

// Nothing customer-facing may print a backend host, a project ref or a URL.
function safe(msg) {
  return String(msg == null ? '' : msg)
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/[a-z0-9-]*supabase[a-z0-9.-]*/gi, '')
    .replace(/\b[a-z]{20}\b/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function accSay(msg) {
  const el = $('acc-warn');
  if (!el) return;
  if (!msg) { el.hidden = true; el.textContent = ''; return; }
  el.hidden = false;
  el.textContent = msg;
}

function accPaint() {
  const sw = $('acc-switch');
  const go = $('acc-go');
  if (!sw || !go) return;
  const signup = state.accMode !== 'signin';
  go.innerHTML = signup
    ? '<span class="i18n-ar">اعمل حساب وكمّل</span><span class="i18n-en">Create the account and continue</span>'
    : '<span class="i18n-ar">دخول وكمّل</span><span class="i18n-en">Sign in and continue</span>';
  sw.innerHTML = signup
    ? '<span class="i18n-ar">عندي حساب بالفعل</span><span class="i18n-en">I already have an account</span>'
    : '<span class="i18n-ar">معنديش حساب</span><span class="i18n-en">I do not have an account</span>';
}

function passRules(pass) {
  return {
    len: pass.length >= 8,
    upper: /[A-Z]/.test(pass),
    num: /[0-9]/.test(pass),
    sym: /[^A-Za-z0-9]/.test(pass)
  };
}

function passPaint() {
  const list = $('acc-rules');
  const input = $('acc-pass');
  if (!list || !input) return true;
  const r = passRules(input.value || '');
  list.querySelectorAll('li').forEach((li) => {
    li.classList.toggle('ok', !!r[li.dataset.rule]);
  });
  return r.len && r.upper && r.num && r.sym;
}

async function accSubmit() {
  if (!sb) { accSay('مش عارف أفتح الحساب دلوقتي. جرّب تاني.'); return; }
  const phoneEl = $('acc-phone');
  const passEl = $('acc-pass');
  if (!phoneEl || !passEl) return;
  const phone = (phoneEl.value || '').replace(/\D/g, '');
  const pass = passEl.value || '';
  if (phone.length < 8) { accSay('اكتب رقم موبايل صح.'); return; }
  if (state.accMode !== 'signin' && !passPaint()) {
    accSay('كمّل شروط كلمة السر اللي تحت الخانة.');
    return;
  }
  if (state.accMode === 'signin' && pass.length < 1) { accSay('اكتب كلمة السر.'); return; }
  const btn = $('acc-go');
  btn.disabled = true;
  accSay('');
  try {
    let res;
    if (state.accMode === 'signin') {
      res = await sb.auth.signInWithPassword({ email: phoneEmail(phone), password: pass });
    } else {
      res = await sb.auth.signUp({ email: phoneEmail(phone), password: pass, options: { data: { phone } } });
    }
    if (res.error) {
      const m = String(res.error.message || '');
      if (/already registered|already been registered/i.test(m)) {
        state.accMode = 'signin'; accPaint();
        accSay('الرقم ده عليه حساب بالفعل. اكتب كلمة السر واضغط دخول.');
      } else if (/Invalid login credentials/i.test(m)) {
        accSay('الرقم أو كلمة السر مش مظبوطين.');
      } else if (/Password should/i.test(m)) {
        accSay('كلمة السر ٦ حروف على الأقل.');
      } else {
        accSay('مش عارف أكمّل بالحساب دلوقتي. جرّب تاني.');
      }
      btn.disabled = false;
      return;
    }
    if (!res.data || !res.data.session) {
      state.accMode = 'signin'; accPaint();
      accSay('الحساب اتعمل. اضغط دخول بنفس الرقم وكلمة السر.');
      btn.disabled = false;
      return;
    }
    state.account = { phone };
    setStep(1);
  } catch (e) {
    accSay('النت قطع. جرّب تاني.');
  }
  btn.disabled = false;
}

let resendTimer = null;
let resendUntil = 0;

function emailSay(msg) {
  const el = $('acc-email-warn');
  if (!el) return;
  if (!msg) { el.hidden = true; el.textContent = ''; return; }
  el.hidden = false;
  el.innerHTML = bi(msg);
}

function resendPaint() {
  const btn = $('acc-send');
  if (!btn) return;
  const left = Math.ceil((resendUntil - Date.now()) / 1000);
  if (left > 0) {
    btn.disabled = true;
    btn.innerHTML = '<span class="i18n-ar">إعادة إرسال الكود بعد ' + left + '</span><span class="i18n-en">Resend the code in ' + left + '</span>';
  } else {
    btn.disabled = false;
    btn.innerHTML = '<span class="i18n-ar">إعادة إرسال الكود</span><span class="i18n-en">Resend the code</span>';
  }
}

function startResend(seconds) {
  resendUntil = Date.now() + seconds * 1000;
  clearInterval(resendTimer);
  resendPaint();
  resendTimer = setInterval(function () {
    resendPaint();
    if (Date.now() >= resendUntil) clearInterval(resendTimer);
  }, 250);
}

function accEmailValid() {
  const v = ($('acc-email').value || '').trim();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? v : '';
}

async function accSendCode() {
  if (!sb) { emailSay('مش عارف أبعت الكود دلوقتي. جرّب تاني.'); return; }
  const email = accEmailValid();
  if (!email) { emailSay('اكتب إيميل صح.'); return; }
  emailSay('');
  const btn = $('acc-send');
  btn.disabled = true;
  const { error } = await sb.auth.signInWithOtp({ email: email, options: { shouldCreateUser: true } });
  if (error) {
    const m = String(error.message || '');
    emailSay(/after \d+ seconds|rate limit/i.test(m)
      ? 'استنى ١٠ ثواني وجرّب تاني.'
      : 'مش عارف أبعت الكود دلوقتي. جرّب تاني.');
    btn.disabled = false;
    return;
  }
  emailSay('بعتنالك كود على الإيميل. اكتبه في خانة الكود.');
  startResend(60);
}

async function accVerifyCode() {
  if (!sb) { emailSay('مش عارف أدخّلك دلوقتي. جرّب تاني.'); return; }
  const email = accEmailValid();
  if (!email) { emailSay('اكتب إيميل صح.'); return; }
  const token = ($('acc-code').value || '').replace(/\D/g, '');
  if (token.length < 6) { emailSay('الكود ٦ أرقام على الأقل.'); return; }
  const { error } = await sb.auth.verifyOtp({ email: email, token: token, type: 'email' });
  if (error) { emailSay('الكود مش مظبوط أو انتهت صلاحيته. اطلب كود جديد.'); return; }
  emailSay('');
  state.account = { email: email };
  setStep(1);
}

/* Google sign-in without leaving our domain: Google Identity Services opens a
   popup that names sahlahaly.com, hands back an ID token, and Supabase accepts
   that token directly. No Supabase callback URL ever appears to the customer. */
function googleButton(box) {
  let tries = 0;
  const paint = () => {
    const g = window.google && window.google.accounts && window.google.accounts.id;
    if (!g) {
      if (++tries < 25) { setTimeout(paint, 400); return; }
      box.hidden = true;
      return;
    }
    const ar = document.documentElement.lang !== 'en';
    g.initialize({
      client_id: GOOGLE_CLIENT_ID,
      ux_mode: 'popup',
      auto_select: false,
      cancel_on_tap_outside: true,
      locale: ar ? 'ar' : 'en',
      callback: async (resp) => {
        if (!resp || !resp.credential) return;
        if (!sb) { accSay('مش عارف أفتح الحساب دلوقتي. جرّب تاني.'); return; }
        const { error } = await sb.auth.signInWithIdToken({ provider: 'google', token: resp.credential });
        if (error) { accSay('جوجل مردش. جرّب تاني أو كمّل بالإيميل.'); return; }
        accSay('');
        state.account = state.account || {};
        setStep(1);
      }
    });
    g.renderButton(box, {
      type: 'standard',
      theme: 'filled_white',
      size: 'large',
      text: 'continue_with',
      shape: 'pill',
      logo_alignment: 'center',
      locale: ar ? 'ar' : 'en',
      width: Math.min(400, Math.max(240, Math.floor(box.clientWidth || 320)))
    });
  };
  paint();
}

function accWire() {
  if (!$('acc-email')) return;
  accPaint();
  passPaint();
  const passInput = $('acc-pass');
  if (passInput) passInput.addEventListener('input', passPaint);
  const gbox = $('acc-google');
  if (gbox) googleButton(gbox);
  const sendBtn = $('acc-send');
  if (sendBtn) sendBtn.addEventListener('click', accSendCode);
  const verifyBtn = $('acc-verify');
  if (verifyBtn) verifyBtn.addEventListener('click', accVerifyCode);
  const emailInput = $('acc-email');
  if (emailInput) emailInput.addEventListener('input', () => emailSay(''));
  const goBtn = $('acc-go');
  if (goBtn) goBtn.addEventListener('click', accSubmit);
  const swBtn = $('acc-switch');
  if (swBtn) swBtn.addEventListener('click', () => {
    const email = accEmailValid();
    if (!email) { const el = $('acc-email'); if (el) el.focus(); emailSay('اكتب إيميلك الأول، وبعدها ابعت الكود.'); return; }
    accSendCode();
  });
  const skipBtn = $('acc-skip');
  if (skipBtn) skipBtn.addEventListener('click', () => { state.account = null; setStep(1); });
  const passInput2 = $('acc-pass');
  if (passInput2) passInput2.addEventListener('keydown', (e) => { if (e.key === 'Enter') accSubmit(); });
  const codeInput = $('acc-code');
  if (codeInput) codeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); accVerifyCode(); } });
}

async function accBoot() {
  if (!sb) { setStep(0); return; }
  try {
    const { data } = await sb.auth.getSession();
    const user = data && data.session && data.session.user;
    if (user) {
      const phone = (user.user_metadata && user.user_metadata.phone) || '';
      state.account = { phone };
      setStep(1);
      return;
    }
  } catch (e) { /* fall through to the gate */ }
  setStep(0);
}

function boot() {
  const params = new URLSearchParams(location.search);
  const system = (params.get('system') || '').toLowerCase();

  if (system === 'teachers') {
    location.replace('/teachers/app#/teacher/signup');
    return;
  }
  /* an invitation is bought first and built after the transfer is accepted */
  if (system === 'invites') {
    location.replace('/invite-setup');
    return;
  }
  if (!SYS[system]) {
    warn('النظام ده مش معروف. ارجع للموقع واختار نظام من الأربعة.');
    $('start-form').hidden = true;
    return;
  }

  state.system = system;
  document.title = 'ابدأ ' + SYS[system].ar + ' — سهلها لي';
  $('start-sub').innerHTML = bi(SYS[system].subAr);
  renderFields();
  accWire();
  accBoot();
  renderPlans();
  loadAddons().then(() => { if (state.step === 3) renderHardware(); });

  $('next').addEventListener('click', next);
  $('back').addEventListener('click', () => setStep(Math.max(1, state.step - 1)));
  $('start-form').addEventListener('submit', (e) => { e.preventDefault(); send(); });

  if (window.SAH && window.SAH.ready) window.SAH.ready.then(() => { if (state.step === 2) renderPlans(); });

  /* the payment link is a switch: while it is empty the pay step just opens the system */
  fetch(SB_URL + '/rest/v1/v_public_settings?select=key,value&key=eq.payment_link', { headers: { apikey: SB_KEY } })
    .then((r) => (r.ok ? r.json() : []))
    .then((rows) => { state.payLink = (rows && rows[0] && rows[0].value) || ''; if (state.step === 3) renderTransfer(); })
    .catch(() => null);
}

boot();
