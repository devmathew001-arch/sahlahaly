/* =========================================================================
   Sahlahaly Menu — NFC tap page settings (owner)
   Runs inside the dashboard shell (menu.css + lib.js), saves into
   menu.restaurants.settings.tap
   ========================================================================= */

import * as L from './lib.js?v=54';
import { BRAND, SOCIAL_ORDER, socialURL } from './brand-icons.js?v=6';

const $ = (s) => document.querySelector(s);
const qp = new URLSearchParams(location.search);

/* the tap bundle: one plan, one hardware price, one shipping price.
   The plan price is read from menu.plans when a premium row exists there,
   otherwise this is the price the plan is sold at. */
const BUNDLE = {
  code: 'premium',
  name: 'Premium',
  price: 1150,
  hardware: 270,
  shipping: 60,
  options: { stickers: '٥ استيكرات NFC', card: 'كارت واحد' }
};

const state = {
  preview: qp.get('preview') === '1',
  rest: null,
  cfg: {},
  plan: null,
  counts: {},
  last: {},
  hw: 'stickers'
};

const total = () => BUNDLE.price + BUNDLE.hardware + BUNDLE.shipping;

/* The tap page and the stickers are Premium-only. Staged: a slug in this list
   keeps the whole screen while the rule rolls out, so the one live example
   (elnakhla, still on Pro) keeps working. Removing a slug closes it here. */
const TAP_EXEMPT = ['elnakhla'];
const entitled = () => String((state.rest && state.rest.plan) || '') === 'premium'
  || TAP_EXEMPT.indexOf(String((state.rest && state.rest.slug) || '')) !== -1;

/* a sticker's last tap, in the owner's words: today, yesterday, or the date */
function when(iso) {
  if (!iso) return 'لسه ما اتلمستش';
  const d = new Date(iso), now = new Date();
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  const t = d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  if (diff <= 0) return 'آخرها النهارده ' + t;
  if (diff === 1) return 'آخرها امبارح ' + t;
  return 'آخرها ' + d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
}

/* --------------------------------------------------------------- bootstrap */
async function boot() {
  L.initChrome();
  paintChrome();

  if (state.preview) {
    state.rest = {
      id: 'preview', slug: 'elnakhla', name_ar: 'مطعم النخلة', logo_url: null, plan: 'premium',
      instagram: 'elnakhla', facebook: 'elnakhla', tiktok: 'elnakhla', whatsapp: '201001234567',
      settings: {
        tap: {
          google_review: 'https://g.page/r/demo/review',
          wifi: { ssid: 'ElNakhla_Guest', pass: 'nakhla2027' },
          feedback: true,
          stickers: [1, 2, 3, 4, 5].map((n) => ({ code: 'st-' + n, label: 'ترابيزة ' + n }))
        }
      }
    };
    state.counts = { 'st-1': 184, 'st-2': 141, 'st-3': 96, 'st-4': 58, 'st-5': 22 };
    state.cfg = state.rest.settings.tap;
    return draw();
  }

  if (!L.getSession()) { location.href = './index.html'; return; }

  const r = await L.api.rpc('my_restaurants');
  const list = (r && r.ok && Array.isArray(r.body)) ? r.body : [];
  if (!list.length) { location.href = './index.html'; return; }

  const wanted = qp.get('r');
  const pick = (wanted && list.find((x) => x.slug === wanted)) || list[0];
  state.rest = await L.api.one('restaurants', { id: 'eq.' + pick.restaurant_id, select: 'id,slug,name_ar,logo_url,plan,settings' });
  state.cfg = (state.rest.settings || {}).tap || {};

  if (!entitled()) { paintUpgrade(); return; }

  /* the tap bundle is the Premium plan and nothing else: its price comes from
     the premium row, never from the plan the restaurant happens to be on now */
  try {
    const plans = await L.api.sel('plans', { select: 'code,name_ar,price_monthly' });
    const prem = (plans || []).find((p) => p.code === BUNDLE.code);
    if (prem && Number(prem.price_monthly) > 0) {
      BUNDLE.price = Number(prem.price_monthly);
      BUNDLE.name = prem.name_ar || BUNDLE.name;
    }
    state.plan = (plans || []).find((p) => p.code === String(state.rest.plan || '')) || null;
  } catch (e) { /* keep the shipped price */ }

  try {
    const ev = await L.api.sel('events', { restaurant_id: 'eq.' + state.rest.id, kind: 'eq.qr_scan', select: 'entity_id,created_at', order: 'created_at.desc', limit: 500 });
    (ev || []).forEach((e) => {
      state.counts[e.entity_id] = (state.counts[e.entity_id] || 0) + 1;
      if (!state.last[e.entity_id]) state.last[e.entity_id] = e.created_at;
    });
  } catch (e) {}

  draw();
}

/* --------------------------------------------------------------- upgrade */
/* A restaurant that is not on Premium sees what the page is and how to get it
   instead of settings it cannot save or hardware it cannot order. */
function paintUpgrade() {
  const r = state.rest;
  const wa = 'https://wa.me/201289301046?text=' + encodeURIComponent('عايز أرقّي باقة ' + (r.name_ar || '') + ' لبريميوم عشان صفحة التاتش والاستيكرات');
  $('#brandName').textContent = r.name_ar || 'المطعم';
  $('#pageCrumb').textContent = 'المنيو · ' + (r.name_ar || '');
  $('#saveBtn').style.display = 'none';
  $('#planBadge').style.display = 'none';
  document.querySelector('.view').innerHTML = `
    <section class="card card-pad stack" style="max-width:760px;margin:6px auto 0">
      <span class="badge accent" style="align-self:flex-start">Premium</span>
      <h2 style="margin:0;font-size:24px">صفحة التاتش ضمن باقة بريميوم</h2>
      <p class="hint" style="font-size:13.5px;line-height:1.9;margin:0">
        الاستيكرات وصفحة التاتش اللي الزائر بيفتحها لما يلمس الاستيكر — المنيو، التقييم، الاقتراحات، الواي فاي — بتتباع مع باقة بريميوم بس.
        باقتك الحالية مش شاملة الصفحة دي، فمفيش استيكرات ولا صفحة بتشتغل عليها.
      </p>
      <div class="sum" style="margin-block:4px">
        <div class="sum-row"><span>باقة بريميوم · الصفحة والتات والولاء</span><b>${L.num(BUNDLE.price)} ج.م</b></div>
        <div class="sum-row"><span>الهاردوير · ٥ استيكرات أو كارت</span><b>+${L.num(BUNDLE.hardware)} ج.م</b></div>
        <div class="sum-row"><span>الشحن</span><b>+${L.num(BUNDLE.shipping)} ج.م</b></div>
        <div class="sum-total"><span>الإجمالي</span><b>${L.num(total())} ج.م</b></div>
      </div>
      <div class="row" style="gap:10px;flex-wrap:wrap">
        <a class="btn primary" href="${wa}" target="_blank" rel="noopener">اطلب الترقية على واتساب</a>
        <a class="btn ghost" href="./index.html#pricing">شوف الباقات</a>
      </div>
      <p class="hint" style="margin:0">لو الاستيكرات وصلتلك بالفعل، كلّمنا وهنفعّلها مع الترقية.</p>
    </section>`;
}

/* ------------------------------------------------------------------ chrome */
function paintChrome() {
  $('#brandLogo').src = 'https://sahlahaly.com/assets/logo.png';
  $('#btnTheme').innerHTML = L.ic(L.getTheme() === 'dark' ? 'sun' : 'moon');
  $('#btnBack').innerHTML = L.ic('arrow');
  $('#menuBtn').innerHTML = L.ic('menu');
  $('#viewSite').innerHTML = L.ic('globe') + '<span>افتح المنيو</span>';
  $('#btnTheme').onclick = () => {
    L.setTheme(L.getTheme() === 'dark' ? 'light' : 'dark');
    $('#btnTheme').innerHTML = L.ic(L.getTheme() === 'dark' ? 'sun' : 'moon');
  };
  $('#menuBtn').onclick = () => {
    $('#side').classList.add('open');
    const scrim = document.createElement('div');
    scrim.className = 'side-scrim';
    scrim.onclick = () => { $('#side').classList.remove('open'); scrim.remove(); };
    document.body.appendChild(scrim);
  };
  $('#viewSite').onclick = () => { if (state.rest) window.open('../menu/' + state.rest.slug, '_blank'); };

  const NAV = [
    { label: 'الإدارة', items: [
      ['overview', 'grid', 'نظرة عامة'], ['orders', 'bag', 'الطلبات'], ['kitchen', 'flame', 'المطبخ'],
      ['tables', 'table', 'الترابيزات'], ['menu', 'book', 'المنيو'], ['offers', 'tag', 'العروض'], ['publishing', 'globe', 'النشر'] ] },
    { label: 'الزوّار', items: [
      ['loyalty', 'card', 'الكارت والولاء'], ['customers', 'users', 'العملاء'],
      ['analytics', 'chart', 'التحليلات'], ['reviews', 'star', 'التقييمات'] ] },
    { label: 'أدوات', items: [['tap', 'qr', 'صفحة التاتش', true] ] },
    { label: 'الحساب', items: [
      ['notifications', 'bell', 'التنبيهات'], ['team', 'team', 'الفريق'],
      ['settings', 'cog', 'الإعدادات'], ['audit', 'history', 'السجل'] ] }
  ];
  $('#nav').innerHTML = NAV.map((g) => `<div class="nav-label">${g.label}</div>` +
    g.items.map(([id, icon, label, on]) => `<a href="${on ? '#' : './app.html#/' + id}"${on ? ' class="on"' : ''}>${L.ic(icon)}<span>${label}</span></a>`).join('')).join('');
}

/* ------------------------------------------------------------------ render */
function base() {
  const canon = /(^|\.)sahlahaly\.com$/i.test(location.hostname);
  return canon ? 'https://sahlahaly.com/menu/' : location.origin + location.pathname.replace(/[^/]*$/, '');
}
const stickerLink = (code) => `${base()}tap.html?r=${encodeURIComponent(state.rest.slug)}&s=${encodeURIComponent(code)}`;

function draw() {
  const r = state.rest, c = state.cfg;
  if (!c.stickers || !c.stickers.length) c.stickers = [1, 2, 3, 4, 5].map((n) => ({ code: 'st-' + n, label: 'ترابيزة ' + n }));

  $('#brandName').textContent = r.name_ar || 'المطعم';
  $('#pageCrumb').textContent = 'المنيو · ' + (r.name_ar || '');
  $('#planBadge').textContent = (state.plan && state.plan.name_ar) || BUNDLE.name;
  $('#fReview').value = c.google_review || '';
  $('#fSsid').value = (c.wifi && c.wifi.ssid) || '';
  $('#fPass').value = (c.wifi && c.wifi.pass) || '';
  $('#fMenu').value = c.menu_url || '';
  $('#swFeedback').checked = c.feedback !== false;
  $('#swWifi').checked = c.wifi_on !== false;
  $('#previewBtn').href = stickerLink((c.stickers[0] || {}).code || 'st-1');

  if (c.hardware_order && c.hardware_order.at) {
    state.hw = c.hardware_order.choice === 'card' ? 'card' : 'stickers';
    document.querySelectorAll('#hwPick input').forEach((i) => { i.checked = i.value === state.hw; });
    document.querySelectorAll('#hwPick .pick-card').forEach((l) => l.classList.toggle('on', l.dataset.v === state.hw));
  }

  drawSocials();
  paintSum();
  drawStickers();
  drawStats();
}


function drawSocials() {
  const extra = state.cfg.socials || {};
  const count = () => SOCIAL_ORDER.filter((k) => String(((state.rest && state.rest[k]) || extra[k] || state.cfg.socials && state.cfg.socials[k]) || '').trim()).length;
  $('#socCount').textContent = count();
  $('#socialFields').innerHTML = SOCIAL_ORDER.map((kind) => {
    const def = BRAND[kind];
    const value = ((state.rest[kind] || extra[kind]) || '').toString();
    return `<div class="field">
      <label for="soc-${kind}"><span class="soc-lab">${def.icon}<span>${def.ar}</span></span></label>
      <input id="soc-${kind}" data-soc="${kind}" dir="ltr" value="${L.esc(value)}" placeholder="${def.placeholder}">
    </div>`;
  }).join('');
  $('#socialFields').querySelectorAll('[data-soc]').forEach((inp) => {
    inp.oninput = () => {
      state.cfg.socials = state.cfg.socials || {};
      state.cfg.socials[inp.dataset.soc] = inp.value.trim();
      $('#socCount').textContent = count();
    };
  });
}

function paintSum() {
  const done = state.cfg.hardware_order && state.cfg.hardware_order.at;
  $('#sum').innerHTML =
    `<div class="sum-row"><span>باقة ${BUNDLE.name} · الصفحة والتات والولاء</span><b>${L.num(BUNDLE.price)} ج.م</b></div>` +
    `<div class="sum-row"><span>الهاردوير · ${BUNDLE.options[state.hw]}</span><b>+${L.num(BUNDLE.hardware)} ج.م</b></div>` +
    `<div class="sum-row"><span>الشحن</span><b>+${L.num(BUNDLE.shipping)} ج.م</b></div>` +
    `<div class="sum-total"><span>الإجمالي اللي هتدفعه</span><b>${L.num(total())} ج.م</b></div>` +
    `<div class="sum-note">${done ? 'الطلب اتبعت — هنتواصل معاك للتأكيد.' : 'الباقة بتتحسب مرة واحدة، والهاردوير والشحن مرة واحدة مع أول طلب.'}</div>`;
  $('#orderHw').textContent = done ? `اطلب تاني — ${L.num(total())} ج.م` : `اطلب الهاردوير — ${L.num(total())} ج.م`;
  $('#hwBadge').textContent = '+' + L.num(BUNDLE.hardware);
  $('#hwState').innerHTML = done
    ? `<span class="badge ok">وصل طلب هاردوير</span> ${BUNDLE.options[state.cfg.hardware_order.choice === 'card' ? 'card' : 'stickers']} · ${String(state.cfg.hardware_order.at).slice(0, 10)}`
    : 'لسه مطلبتش هاردوير.';
}

function drawStickers() {
  const host = $('#stickList');
  $('#stickCount').textContent = state.cfg.stickers.length;
  host.innerHTML = state.cfg.stickers.map((s, i) => `
    <div class="stick" data-i="${i}">
      <div class="qr" data-qr="${L.esc(s.code)}"></div>
      <div class="info">
        <input value="${L.esc(s.label || '')}" data-lab="${i}" aria-label="اسم الاستيكر">
        <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700;color:var(--muted)">
          <span>رقم الترابيزة</span>
          <input value="${L.esc(s.table || '')}" data-tbl="${i}" aria-label="رقم الترابيزة" placeholder="—" inputmode="numeric" style="width:62px;max-width:62px;text-align:center;font-variant-numeric:tabular-nums">
        </label>
        <div class="link" style="white-space:normal;word-break:break-all;line-height:1.5">${L.esc(stickerLink(s.code))}</div>
      </div>
      <div class="cnt"><b>${L.num(state.counts[s.code] || 0)}</b> لمسة
        <div class="tiny muted" style="font-weight:600;margin-block-start:2px">${when(state.last[s.code])}</div></div>
      <div class="acts">
        <button class="icon-btn" data-copy="${L.esc(s.code)}" title="انسخ اللينك" type="button">${L.ic('copy')}</button>
        <button class="icon-btn" data-del="${i}" title="امسح" type="button">${L.ic('trash')}</button>
      </div>
    </div>`).join('');

  host.querySelectorAll('[data-qr]').forEach((node) => {
    if (!window.QRCode) return;
    node.innerHTML = '';
    new window.QRCode(node, { text: stickerLink(node.dataset.qr), width: 88, height: 88, correctLevel: window.QRCode.CorrectLevel.M, colorDark: '#111118', colorLight: '#ffffff' });
  });
  host.querySelectorAll('[data-lab]').forEach((inp) => {
    inp.oninput = () => { state.cfg.stickers[Number(inp.dataset.lab)].label = inp.value; };
  });
  host.querySelectorAll('[data-tbl]').forEach((inp) => {
    inp.oninput = () => { state.cfg.stickers[Number(inp.dataset.tbl)].table = inp.value.trim(); };
  });
  host.querySelectorAll('[data-copy]').forEach((b) => {
    b.onclick = async () => {
      const link = stickerLink(b.dataset.copy);
      try { await navigator.clipboard.writeText(link); L.toast('اتنسخ'); } catch (e) { L.toast(link, 'info'); }
    };
  });
  host.querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = () => {
      if (state.cfg.stickers.length <= 1) { L.toast('سيب استيكر واحد على الأقل', 'bad'); return; }
      state.cfg.stickers.splice(Number(b.dataset.del), 1);
      drawStickers(); drawStats();
    };
  });
}

function drawStats() {
  const rows = state.cfg.stickers.map((s) => ({ label: s.label || s.code, n: state.counts[s.code] || 0 }));
  const all = rows.reduce((a, b) => a + b.n, 0);
  const max = Math.max(1, ...rows.map((r) => r.n));
  $('#tapTotal').textContent = L.num(all);
  $('#stats').innerHTML = rows.map((r) => `<div class="tap-row">
      <span>${L.esc(r.label)}</span>
      <div class="tap-bar"><i style="width:${Math.round((r.n / max) * 100)}%"></i></div>
      <b>${L.num(r.n)}</b>
    </div>`).join('');
}

/* ------------------------------------------------------------------ saving */
async function save() {
  if (!entitled()) { L.toast('صفحة التاتش ضمن باقة بريميوم', 'bad'); return; }
  const cfg = {
    ...state.cfg,
    google_review: $('#fReview').value.trim(),
    wifi: { ssid: $('#fSsid').value.trim(), pass: $('#fPass').value },
    wifi_on: $('#swWifi').checked,
    feedback: $('#swFeedback').checked,
    menu_url: $('#fMenu').value.trim(),
    socials: { ...(state.cfg.socials || {}) },
    stickers: state.cfg.stickers,
    updated_at: new Date().toISOString()
  };
  state.cfg = cfg;
  if (state.preview) { L.toast('معاينة — مفيش حفظ', 'info'); return; }
  /* a sticker with a table number gets a token the order path already understands: the
     dining table's qr_token. Reuse the table this sticker already owns, else a table with
     that number, else create one whose token is unique to this venue. */
  for (const s of cfg.stickers) {
    const num = String(s.table || '').trim();
    if (!num) { delete s.table_token; continue; }
    const tok = `${state.rest.slug}__${s.code}`, rid = 'eq.' + state.rest.id;
    try {
      const mine = await L.api.one('dining_tables', { select: 'qr_token,label', restaurant_id: rid, qr_token: 'eq.' + tok });
      if (mine) {
        if (mine.label !== num) await L.api.upd('dining_tables', { restaurant_id: rid, qr_token: 'eq.' + tok }, { label: num });
        s.table_token = tok; continue;
      }
      const same = await L.api.one('dining_tables', { select: 'qr_token', restaurant_id: rid, label: 'eq.' + num });
      if (same) { s.table_token = same.qr_token; continue; }
      await L.api.ins('dining_tables', { restaurant_id: state.rest.id, label: num, seats: 2, qr_token: tok });
      s.table_token = tok;
    } catch (e) { L.toast('مش قادرين نربط الاستيكر بترابيزة', 'bad'); }
  }
  const btn = $('#saveBtn'); btn.disabled = true;
  try {
    const settings = { ...(state.rest.settings || {}), tap: cfg };
    const cols = { instagram: cfg.socials.instagram || '', facebook: cfg.socials.facebook || '', tiktok: cfg.socials.tiktok || '', whatsapp: cfg.socials.whatsapp || '' };
    await L.api.upd('restaurants', { id: 'eq.' + state.rest.id }, { settings, ...cols });
    Object.assign(state.rest, cols);
    state.rest.settings = settings;
    L.toast('اتحفظ');
  } catch (e) {
    L.toast(e.status === 401 || e.status === 403 ? 'مش مسموح — سجّل دخول تاني' : 'مش قادرين نحفظ، جرّب تاني', 'bad');
  } finally { btn.disabled = false; }
}

async function orderHardware() {
  if (!entitled()) { L.toast('الاستيكرات بتتباع مع باقة بريميوم', 'bad'); return; }
  const address = $('#hAddr').value.trim(), phone = $('#hPhone').value.trim(),
    phone2 = $('#hPhone2').value.trim(), email = $('#hEmail').value.trim();
  if (address.length < 8) { L.toast('اكتب العنوان بالتفصيل', 'bad'); return; }
  if (phone.replace(/\D/g, '').length < 8) { L.toast('رقم الموبايل مش مظبوط', 'bad'); return; }
  if (!/^\S+@\S+\.\S+$/.test(email)) { L.toast('الإيميل مش مظبوط', 'bad'); return; }

  state.cfg.hardware_order = {
    choice: state.hw,
    plan: BUNDLE.code, plan_price: BUNDLE.price,
    price: BUNDLE.hardware, shipping: BUNDLE.shipping, total: total(),
    address, phone, phone2, email,
    at: new Date().toISOString(), status: 'requested'
  };
  paintSum();
  await save();
  L.toast('وصل طلبك — هنتواصل معاك للتأكيد');
}

/* -------------------------------------------------------------------- wire */
$('#saveBtn').onclick = save;
$('#orderHw').onclick = orderHardware;
$('#addStick').onclick = () => {
  const n = state.cfg.stickers.length + 1;
  state.cfg.stickers.push({ code: 'st-' + n + '-' + Math.random().toString(36).slice(2, 5), label: 'ترابيزة ' + n });
  drawStickers(); drawStats();
};
document.querySelectorAll('#hwPick label').forEach((l) => {
  l.onclick = () => {
    state.hw = l.dataset.v;
    document.querySelectorAll('#hwPick .pick-card').forEach((x) => x.classList.toggle('on', x === l));
    l.querySelector('input').checked = true;
    paintSum();
  };
});
$('#printBtn').onclick = () => {
  const sheet = $('#printSheet');
  sheet.innerHTML = state.cfg.stickers.map((s) => `<div class="tag"><b>${L.esc(state.rest.name_ar || '')}</b>
    <div class="qr" data-pq="${L.esc(s.code)}"></div><span>${L.esc(s.label || '')}</span>
    <span>${L.esc(stickerLink(s.code))}</span></div>`).join('');
  sheet.querySelectorAll('[data-pq]').forEach((node) => {
    if (!window.QRCode) return;
    new window.QRCode(node, { text: stickerLink(node.dataset.pq), width: 128, height: 128, correctLevel: window.QRCode.CorrectLevel.M, colorDark: '#000', colorLight: '#fff' });
  });
  setTimeout(() => window.print(), 140);
};

boot();
