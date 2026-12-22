/* =========================================================================
   Sahlahaly Menu — NFC tap page
   One link per sticker: tap.html?r=<slug>&s=<sticker-code>
   Layout mirrors the reference pass page: cover, round logo, name, stamps,
   QR button, action rows, socials, wordmark.
   ========================================================================= */

import { BRAND as SOCIAL, socialList } from './brand-icons.js?v=6';

const CFG = {
  url: 'https://jnyyjbezwmmliosktxsa.supabase.co',
  key: 'sb_publishable_CmWy0qDoU250H_OjFwJJjw_uMQDqF6J',
  schema: 'menu'
};

/* ---------------------------------------------------------- entitlement */
/* The tap page and its stickers are part of Premium and nothing else.
   Staged on purpose: a slug in this list keeps its page while the rule rolls
   out, so the one live example (elnakhla, still on Pro) does not go blank.
   Removing a slug here closes its page; its stickers and recorded taps stay. */
const TAP_EXEMPT = ['elnakhla'];
const tapEntitled = (rest) => String((rest && rest.plan) || '') === 'premium' || TAP_EXEMPT.indexOf(String((rest && rest.slug) || '')) !== -1;

/* --------------------------------------------------------------- helpers */
const qp = new URLSearchParams(location.search);
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tr = (ar, en) => (state.lang === 'ar' ? ar : en);

async function rpc(fn, args = {}) {
  try {
    const r = await fetch(`${CFG.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: CFG.key, Authorization: 'Bearer ' + CFG.key, 'Content-Type': 'application/json', 'Content-Profile': CFG.schema },
      body: JSON.stringify(args)
    });
    return { ok: r.ok, status: r.status, body: await r.json().catch(() => null) };
  } catch { return { ok: false, body: null }; }
}

const LS = {
  get(k, d) { try { const v = localStorage.getItem('shm:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('shm:' + k, JSON.stringify(v)); } catch {} }
};

function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), 2400);
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast(tr('اتنسخ', 'Copied')); return true; } catch {}
  try {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove();
    toast(ok ? tr('اتنسخ', 'Copied') : text); return ok;
  } catch { return false; }
}

/* ------------------------------------------------------------------ icons */
const I = {
  qr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><path d="M14 14h3v3h-3zM20 14v.01M20 20v.01M14 20v.01M17 20v.01M20 17v.01"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="3" width="16" height="18" rx="3" fill="#f59a23"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/></svg>',
  wifi: '<svg viewBox="0 0 24 24" fill="none" stroke="#1fae62" stroke-width="2" stroke-linecap="round"><path d="M2.5 8.6a15 15 0 0 1 19 0"/><path d="M5.6 12.3a10.4 10.4 0 0 1 12.8 0"/><path d="M8.7 16a6 6 0 0 1 6.6 0"/><circle cx="12" cy="19.4" r="1.3" fill="#1fae62" stroke="none"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="#4f6bff"><rect x="3" y="6" width="18" height="14" rx="3.4"/><path d="M3 8.4 12 13l9-4.6" stroke="#fff" stroke-width="1.6" fill="none" stroke-linejoin="round"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="#00a69a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 3h3l1.5 4-2 1.5a12 12 0 0 0 6.5 6.5L17 13l4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.2 2 2 0 0 1 6.5 3z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="#e24242" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.4 4.9 13a4.6 4.6 0 0 1 6.5-6.5l.6.6.6-.6A4.6 4.6 0 0 1 19.1 13z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m12 2.6 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z"/></svg>',
  ig: '<svg viewBox="0 0 24 24"><defs><linearGradient id="igg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#fdc468"/><stop offset=".5" stop-color="#df4996"/><stop offset="1" stop-color="#5b4ee5"/></linearGradient></defs><rect x="2.6" y="2.6" width="18.8" height="18.8" rx="5.4" fill="url(#igg)"/><circle cx="12" cy="12" r="4.1" fill="none" stroke="#fff" stroke-width="1.9"/><circle cx="17.4" cy="6.6" r="1.25" fill="#fff"/></svg>',
  tt: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#111"/><path d="M15.6 6.2h-1.9v8.3a2 2 0 1 1-1.6-1.96V10.6a4 4 0 1 0 3.6 3.98V9.2a4.2 4.2 0 0 0 2.5.82V8.1a2.3 2.3 0 0 1-2.6-1.9z" fill="#fff"/></svg>',
  fb: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#1877f2"/><path d="M13.6 20v-6.2h2.1l.35-2.5h-2.45V9.7c0-.72.24-1.2 1.28-1.2h1.27V6.26c-.6-.08-1.3-.14-2-.14-1.98 0-3.3 1.2-3.3 3.4v1.78H8.7v2.5h2.15V20z" fill="#fff"/></svg>',
  yt: '<svg viewBox="0 0 24 24"><rect x="2" y="4.6" width="20" height="14.8" rx="4.6" fill="#FF0000"/><path d="M10.2 8.7 16.2 12l-6 3.3z" fill="#fff"/></svg>',
  sc: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#FFFC00"/><g transform="translate(4.6,4.6) scale(.617)"><path d="M12.206.793c.99 0 4.347.276 5.93 3.821.529 1.193.403 3.219.299 4.847l-.003.06c-.012.18-.022.345-.03.51.075.045.203.09.401.09.3-.016.659-.12 1.033-.301.165-.088.344-.104.464-.104.182 0 .359.029.509.09.45.149.734.479.734.838.015.449-.39.839-1.213 1.168-.089.029-.209.075-.344.119-.45.135-1.139.36-1.333.81-.09.224-.061.524.12.868l.015.015c.06.136 1.526 3.475 4.791 4.014.255.044.435.27.42.509 0 .075-.015.149-.045.225-.24.569-1.273.988-3.146 1.271-.059.091-.12.375-.164.57-.029.179-.074.36-.134.553-.076.271-.27.405-.555.405h-.03c-.135 0-.313-.031-.538-.074-.36-.075-.765-.135-1.273-.135-.3 0-.599.015-.913.074-.6.104-1.123.464-1.723.884-.853.599-1.826 1.288-3.294 1.288-.06 0-.119-.015-.18-.015h-.149c-1.468 0-2.427-.675-3.279-1.288-.599-.42-1.107-.779-1.707-.884-.314-.045-.629-.074-.928-.074-.54 0-.958.089-1.272.149-.211.043-.391.074-.54.074-.374 0-.523-.224-.583-.42-.061-.192-.09-.389-.135-.567-.046-.181-.105-.494-.166-.57-1.918-.222-2.95-.642-3.189-1.226-.031-.063-.052-.15-.055-.225-.015-.243.165-.465.42-.509 3.264-.54 4.73-3.879 4.791-4.02l.016-.029c.18-.345.224-.645.119-.869-.195-.434-.884-.658-1.332-.809-.121-.029-.24-.074-.346-.119-1.107-.435-1.257-.93-1.197-1.273.09-.479.674-.793 1.168-.793.146 0 .27.029.383.074.42.194.789.3 1.104.3.234 0 .384-.06.465-.105l-.046-.569c-.098-1.626-.225-3.651.307-4.837C7.392 1.077 10.739.807 11.727.807l.419-.015h.06z" fill="#111"/></g></svg>',
  wa: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#25D366"/><g transform="translate(4.6,4.6) scale(.617)"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" fill="#fff"/></g></svg>',
  xx: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#0f1419"/><g transform="translate(5.6,5.6) scale(.533)"><path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" fill="#fff"/></g></svg>',
  google: '<svg viewBox="0 0 48 48"><path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-2.8-.4-4.1H24v7.5h12c-.2 2-1.5 5-4.4 7l6.7 5.2c4-3.7 6.8-9.1 6.8-15.6z"/><path fill="#34A853" d="M24 46c6 0 11-2 14.6-5.4l-6.9-5.4c-1.9 1.3-4.4 2.2-7.7 2.2-5.9 0-10.9-3.9-12.7-9.2l-7.1 5.5C7.8 41 15.3 46 24 46z"/><path fill="#FBBC05" d="M11.3 28.2A13.6 13.6 0 0 1 10.6 24c0-1.5.3-2.9.7-4.2l-7.1-5.5A22 22 0 0 0 2 24c0 3.5.8 6.9 2.2 9.7z"/><path fill="#EA4335" d="M24 10.6c4.2 0 7 1.8 8.6 3.3l6.1-6C35 4.3 30 2 24 2 15.3 2 7.8 7 4.2 14.3l7.1 5.5C13.1 14.5 18.1 10.6 24 10.6z"/></svg>',
  gpay: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.6 12.2c0-.6-.05-1.2-.16-1.75H12v3.3h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.75 3-4.3 3-7.05z"/><path d="M12 22c2.7 0 4.95-.9 6.6-2.4l-3.2-2.5c-.9.6-2.05.95-3.4.95-2.6 0-4.8-1.75-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z" opacity=".85"/><path d="M6.4 13.95a6 6 0 0 1 0-3.9V7.45H3.1a10 10 0 0 0 0 9.1z" opacity=".7"/><path d="M12 6c1.47 0 2.8.5 3.85 1.5l2.85-2.85A10 10 0 0 0 3.1 7.45l3.3 2.6C7.2 7.75 9.4 6 12 6z" opacity=".9"/></svg>'
};

/* ------------------------------------------------------------------ state */
const state = {
  lang: qp.get('lang') || LS.get('site_lang', 'ar'),
  slug: qp.get('r') || '',
  sticker: qp.get('s') || '',
  table: qp.get('t') || '',
  demo: qp.get('demo') === '1',
  site: null, rest: null, tap: {}, card: null, token: null
};

function demoConfig(site) {
  return {
    enabled: true,
    google_review: site.restaurant.maps_url || 'https://maps.google.com',
    wifi: { ssid: 'ElNakhla_Guest', pass: 'nakhla2027' },
    feedback: true,
    stickers: [
      { code: 'st-1', label: 'ترابيزة 1' }, { code: 'st-2', label: 'ترابيزة 2' }, { code: 'st-3', label: 'ترابيزة 3' },
      { code: 'st-4', label: 'الكاشير' }, { code: 'st-5', label: 'الشباك' }
    ]
  };
}

/* ---------------------------------------------------------------- routing */
function baseDir() {
  const canon = /(^|\.)sahlahaly\.com$/i.test(location.hostname);
  return canon ? 'https://sahlahaly.com/menu/' : location.origin + location.pathname.replace(/[^/]*$/, '');
}

function menuURL() {
  const canon = /(^|\.)sahlahaly\.com$/i.test(location.hostname);
  const custom = state.tap.menu_url;
  if (custom) return custom;
  const base = canon ? `/menu/${encodeURIComponent(state.slug)}` : `./site.html#/r/${encodeURIComponent(state.slug)}`;
  const st = (state.tap.stickers || []).find(x => x.code === state.sticker) || {};
  const tbl = state.table || st.table_token || state.tap.table;
  return tbl ? `${base}?t=${encodeURIComponent(tbl)}` : base;
}
const cardURL = token => `./card.html#/c/${encodeURIComponent(token || '')}`;

/* Google Wallet on iPhone is US-only (launched 17 Nov 2026), so an Egyptian
   iPhone guest has nowhere to put the pass: no wallet button there at all */
const IS_IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const stickerLabel = () => ((state.tap.stickers || []).find(x => x.code === state.sticker) || {}).label || '';

/* ------------------------------------------------------------------- boot */
async function boot() {
  document.documentElement.lang = state.lang;
  document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
  $('#langBtn').textContent = state.lang === 'ar' ? 'English' : 'العربية';

  if (!state.slug) return dead(tr('الرابط ناقص', 'This link is incomplete'),
    tr('افتح الصفحة من الاستيكر اللي على الترابيزة.', 'Open it from the sticker on the table.'));

  const r = await rpc('public_site', { p_slug: state.slug });
  if (!r.ok || !r.body || r.body.ok === false || !r.body.restaurant) {
    return dead(tr('المطعم مش موجود', 'Restaurant not found'), tr('اتأكد من اللينك أو كلّم المطعم.', 'Check the link or ask the restaurant.'));
  }
  state.site = r.body;
  state.rest = r.body.restaurant;
  if (!tapEntitled(state.rest)) {
    const nm = state.lang === 'ar' ? (state.rest.name_ar || state.rest.name_en || '') : (state.rest.name_en || state.rest.name_ar || '');
    return dead(tr('الصفحة مش متاحة', 'This page is not available'),
      tr(`صفحة التاتش بتاعة ${nm} مش مفعّلة دلوقتي.`, `The tap page for ${nm} is not active right now.`));
  }
  state.tap = state.demo ? demoConfig(state.site) : ((state.rest.settings || {}).tap || {});
  if (state.table) state.tap.table = state.table;

  document.title = `${state.rest.name_ar || state.rest.name_en || ''} — ${tr('اطلب وقيّم', 'Order & review')}`;
  const tc = document.querySelector('meta[name="theme-color"]');
  if (tc) tc.setAttribute('content', '#ffffff');

  state.token = state.demo ? (qp.get('card') === '1' ? 'demo-card' : null) : LS.get('card_' + state.slug, null);
  if (state.token) await loadCard();

  render();
  logTap();

  const o = qp.get('open');
  if (o === 'qr') openQr();
  else if (o === 'feedback') openFeedback();
  else if (o === 'wifi') openWifi();
  else if (o === 'join') openJoin();
  else if (o === 'menu') openMenu();
  else if (o === 'wallet') openWallet();
}

async function loadCard() {
  if (state.demo) { state.card = { name: 'ماتيو', points: 120, stamps: 3, token: 'demo-card', membership_no: 'C0041820' }; return; }
  const r = await rpc('card_by_token', { p_token: state.token });
  if (r.ok && r.body && r.body.ok) {
    state.card = { name: r.body.customer.name, points: r.body.customer.points, stamps: r.body.customer.stamps, token: r.body.card.token, membership_no: r.body.customer.membership_no };
  } else { state.token = null; state.card = null; }
}

function logTap() {
  if (state.demo) return;
  const key = 'tap:' + state.slug + ':' + (state.sticker || 'direct');
  try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch {}
  let sid = null;
  try { sid = sessionStorage.getItem('tap:sid') || (sessionStorage.setItem('tap:sid', Math.random().toString(36).slice(2, 10)), sessionStorage.getItem('tap:sid')); } catch {}
  rpc('track', {
    p_slug: state.slug, p_kind: 'qr_scan', p_entity: state.sticker || 'direct', p_session: sid,
    p_meta: { page: 'tap', label: stickerLabel() || null, table: state.tap.table || null, v: 1 }
  });
}

/* ----------------------------------------------------------------- render */
function render() {
  const rest = state.rest, loy = state.site.loyalty || {}, goal = loy.stamp_goal || 8;
  const stamps = state.card ? (state.card.stamps || 0) : 0;
  const name = state.lang === 'ar' ? (rest.name_ar || rest.name_en) : (rest.name_en || rest.name_ar);
  const tagline = state.lang === 'ar' ? (rest.tagline_ar || rest.tagline_en || '') : (rest.tagline_en || rest.tagline_ar || '');
  const cover = rest.cover_url || rest.logo_url || '';
  const reward = state.lang === 'ar' ? (loy.stamp_reward_ar || loy.stamp_reward_en) : (loy.stamp_reward_en || loy.stamp_reward_ar);
  const line = state.card
    ? tr(`${stamps} / ${goal} أختام على ${reward || 'هدية من المطعم'}`, `${stamps} / ${goal} stamps towards ${reward || 'a treat'}`)
    : tr(`${goal} أختام على ${reward || 'هدية من المطعم'}`, `${goal} stamps towards ${reward || 'a treat'}`);

  $('#heroImg').innerHTML = `${cover ? `<img id="coverImg" src="${esc(cover)}" alt="">` : ''}`;
  const logo = $('#logo');
  logo.hidden = false;
  logo.innerHTML = rest.logo_url ? `<img src="${esc(rest.logo_url)}" alt="">` : esc((name || 'S').trim().charAt(0));

  $('#head').innerHTML = `<h1>${esc(name)}</h1>${tagline ? `<p>${esc(tagline)}</p>` : ''}`;

  $('#stamps').innerHTML = `
    <div class="sline"><span class="heart">${I.heart}</span><span class="txt">${esc(line)}</span></div>
    <div class="dots">${Array.from({ length: Math.min(goal, 12) }).map((_, i) => `<i class="${i < stamps ? 'on' : ''}"></i>`).join('')}</div>`;

  const cta = $('#qrCta');
  cta.hidden = false;
  cta.innerHTML = `${I.qr}<span>${state.card ? tr('اعرض كود الكارت', 'Show my QR code') : tr('اعمل كارت المطعم', 'Get my loyalty card')}</span>`;
  cta.onclick = () => state.card ? openQr() : openJoin();

  $('#list').innerHTML = rows();
  $('#list').querySelectorAll('[data-k]').forEach(b => { b.onclick = () => onRow(b.dataset.k); });

  /* a row of brand marks under the action rows, only what the owner filled */
  const links = socialList(rest, state.tap.socials);
  $('#socials').innerHTML = links.map((s) => {
    const def = SOCIAL[s.kind];
    return `<a href="${esc(s.url)}" target="_blank" rel="noopener" aria-label="${esc(def.en)}" title="${esc(tr(def.ar, def.en))}">${def.icon}</a>`;
  }).join('');
  $('#socials').hidden = !links.length;

  $('#wordmark').innerHTML = `${I.heart}<span>${tr('من', 'by')}</span> <b>Sahlahaly</b>`;
  $('#langBtn').onclick = () => {
    state.lang = state.lang === 'ar' ? 'en' : 'ar';
    LS.set('site_lang', state.lang);
    document.documentElement.lang = state.lang;
    document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
    $('#langBtn').textContent = state.lang === 'ar' ? 'English' : 'العربية';
    render();
  };
}

function row(k, icon, label, sub) {
  return `<button class="row" type="button" data-k="${k}">
    <span class="ic">${icon}</span>
    <span class="lab">${esc(label)}${sub ? `<span class="sub">${sub}</span>` : ''}</span>
  </button>`;
}

function rows() {
  const t = state.tap, rest = state.rest, out = [];
  out.push(row('menu', I.menu, tr('المنيو', 'View Menu'), tr('كل الأطباق والعروض', 'Every dish and offer')));
  if (t.google_review) out.push(row('google', I.google, tr('قيّمنا على جوجل', 'Leave a Google Review'), tr('دقيقة من وقتك تفرق', 'A minute of yours goes far')));
  if (t.feedback !== false) out.push(row('feedback', I.chat, tr('صندوق الاقتراحات', 'Suggestion Box'), tr('قولنا رأيك بصراحة', 'Tell us straight')));
  if (t.wifi && t.wifi.ssid && t.wifi_on !== false) out.push(row('wifi', I.wifi, tr('اتصل بالواي فاي', 'Connect to Wi-Fi'), tr('الشبكة والباسورد', 'Network and password')));
  if (rest.phone) out.push(row('call', I.phone, tr('كلّم المطعم', 'Call the restaurant'), tr('للحجز والاستفسار', 'Booking and questions')));
  if (rest.maps_url) out.push(row('map', I.pin, tr('مكان المطعم', 'Find us'), tr('افتح الخريطة', 'Open the map')));
  return out.join('');
}

function onRow(k) {
  /* the menu row opens the restaurant's real menu page — nothing is re-rendered here */
  if (k === 'menu') return location.href = menuURL();
  if (k === 'google') return openGoogle();
  if (k === 'feedback') return openFeedback();
  if (k === 'wifi') return openWifi();
  if (k === 'call') return location.href = 'tel:' + String(state.rest.phone).replace(/[^\d+]/g, '');
  if (k === 'map') return window.open(state.rest.maps_url, '_blank', 'noopener');
  if (k.indexOf('social:') === 0) {
    const hit = socialList(state.rest, state.tap.socials).find(s => s.kind === k.slice(7));
    if (hit) window.open(hit.url, '_blank', 'noopener');
    return;
  }
}

/* ----------------------------------------------------------------- sheets */
function openMenu() { location.href = menuURL(); }

function openGoogle() {
  sheet({
    title: tr('تقييم على جوجل', 'Google review'),
    sub: tr('هتفتح صفحة المطعم على جوجل ماب.', 'Opens the restaurant on Google Maps.'),
    body: `<div class="done">
        <span class="tick" style="background:#eef3fe;color:#4285F4"><span style="width:26px;height:26px;display:grid">${I.google}</span></span>
        <b>${tr('دقيقة من وقتك بتفرق', 'A minute of yours goes a long way')}</b>
        <p>${tr('قول رأيك بصراحة — الناس بتقرا التقييمات قبل ما تيجي.', 'Be honest — people read reviews before they come.')}</p>
      </div>
      <div class="sheet-actions">
        <button class="btn primary" id="gGo" type="button">${tr('افتح جوجل', 'Open Google')}</button>
        <button class="btn ghost" id="gCancel" type="button">${tr('مش دلوقتي', 'Not now')}</button>
      </div>`
  });
  $('#gCancel').onclick = closeSheet;
  $('#gGo').onclick = () => { window.open(state.tap.google_review, '_blank', 'noopener'); closeSheet(); };
}

function openWifi() {
  const w = state.tap.wifi || {};
  sheet({
    title: tr('الواي فاي', 'Wi-Fi'),
    sub: tr('الشبكة والباسورد.', 'Network and password.'),
    body: `<div class="wifi-card">
        <div class="wifi-line"><span class="k">${tr('الشبكة', 'Network')}</span><span class="v">${esc(w.ssid || '')}</span></div>
        <div class="wifi-line"><span class="k">${tr('الباسورد', 'Password')}</span><span class="v">${esc(w.pass || '')}</span>
          <button type="button" id="copyPass">${tr('انسخ', 'Copy')}</button></div>
      </div>
      <p class="hint">${tr('لو مش لاقي الشبكة: الإعدادات ← واي فاي ← اختار الشبكة دي.', 'If you cannot see it: Settings → Wi-Fi → pick the network.')}</p>`
  });
  $('#copyPass').onclick = () => copyText(w.pass || '');
}

function openFeedback() {
  sheet({
    title: tr('صندوق الاقتراحات', 'Honest feedback'),
    sub: tr('اتكلم براحتك — الرسالة بتوصل من غير اسم.', 'Speak freely — it reaches us without your name.'),
    body: `<div class="stars" id="stars">${Array.from({ length: 5 }).map((_, i) => `<button type="button" data-v="${i + 1}" aria-label="${i + 1}">${I.star}</button>`).join('')}</div>
      <div class="field" style="margin-block-start:6px">
        <label for="fbText">${tr('قولنا إيه اللي عجبك أو إيه اللي نصلحه', 'What did you love, or what should we fix?')}</label>
        <textarea id="fbText" placeholder="${tr('مثال: الأكل جامد بس الانتظار كان طويل…', 'e.g. Food was great, the wait was long…')}"></textarea>
      </div>
      <p class="err" id="fbErr" hidden></p>
      <div class="sheet-actions">
        <button class="btn primary" id="fbSend" type="button">${tr('ابعت', 'Send')}</button>
        <button class="btn ghost" id="fbCancel" type="button">${tr('إلغاء', 'Cancel')}</button>
      </div>`
  });
  let rating = 0;
  const stars = $('#stars');
  stars.querySelectorAll('button').forEach(b => {
    b.onclick = () => {
      rating = Number(b.dataset.v);
      stars.querySelectorAll('button').forEach(x => x.classList.toggle('on', Number(x.dataset.v) <= rating));
    };
  });
  $('#fbCancel').onclick = closeSheet;
  $('#fbSend').onclick = async () => {
    const text = $('#fbText').value.trim(), err = $('#fbErr');
    if (!rating) { err.hidden = false; err.textContent = tr('اختار تقييم من النجوم الأول', 'Pick a star rating first'); return; }
    if (text.length < 3) { err.hidden = false; err.textContent = tr('اكتب سطر واحد على الأقل', 'Write at least one line'); return; }
    const btn = $('#fbSend'); btn.disabled = true; btn.textContent = tr('بيبعت…', 'Sending…');
    const r = state.demo ? { ok: true, body: { ok: true } }
      : await rpc('submit_review', { p_slug: state.slug, p_name: tr('زائر', 'Guest'), p_rating: rating, p_comment: text });
    if (!r.ok || !r.body || r.body.ok === false) {
      btn.disabled = false; btn.textContent = tr('ابعت', 'Send');
      err.hidden = false; err.textContent = tr('مش قادرين نبعت دلوقتي، جرّب تاني', 'Could not send right now, try again');
      return;
    }
    sheet({ title: tr('وصلت', 'Sent'), sub: '', body: `<div class="done"><span class="tick">${I.check}</span>
      <b>${tr('شكرًا على وقتك', 'Thanks for taking the time')}</b>
      <p>${tr('المطعم هيقرا رسالتك.', 'The restaurant will read it.')}</p>
      <button class="btn primary" id="fbDone" type="button" style="margin-block-start:6px;min-width:150px">${tr('تمام', 'Done')}</button></div>` });
    $('#fbDone').onclick = closeSheet;
  };
}

function openJoin() {
  sheet({
    title: tr('كارت المطعم', 'Loyalty card'),
    sub: tr('اسمك ورقم موبايلك وبس — النقاط بتتجمع لوحدها.', 'Just your name and phone.'),
    body: `<div class="field"><label for="jName">${tr('الاسم', 'Name')}</label><input id="jName" autocomplete="name" placeholder="${tr('اسمك', 'Your name')}"></div>
      <div class="field"><label for="jPhone">${tr('رقم الموبايل', 'Phone')}</label><input id="jPhone" inputmode="tel" autocomplete="tel" placeholder="01xxxxxxxxx"></div>
      <div class="field"><label for="jEmail">${tr('الإيميل (اختياري)', 'Email (optional)')}</label><input id="jEmail" inputmode="email" autocomplete="email" placeholder="you@email.com"></div>
      <div class="field"><label for="jBday">${tr('عيد ميلادك (اختياري)', 'Birthday (optional)')}</label><input id="jBday" type="date"></div>
      <p class="err" id="jErr" hidden></p>
      <p class="hint">${tr('بالضغط على «اعمل الكارت» بتوافق إن المطعم يحفظ اسمك ورقمك لنظام النقاط.', 'By continuing you agree the restaurant keeps your name and number for its points system.')}</p>
      <div class="sheet-actions"><button class="btn primary" id="jGo" type="button">${tr('اعمل الكارت', 'Get my card')}</button></div>`
  });
  $('#jGo').onclick = async () => {
    const name = $('#jName').value.trim(), phone = $('#jPhone').value.trim(), bday = $('#jBday').value || null;
    const email = ($('#jEmail').value || '').trim() || null;
    const err = $('#jErr');
    if (name.length < 2) { err.hidden = false; err.textContent = tr('اكتب اسمك', 'Enter your name'); return; }
    if (phone.replace(/\D/g, '').length < 8) { err.hidden = false; err.textContent = tr('رقم الموبايل مش مظبوط', 'That phone number looks off'); return; }
    const btn = $('#jGo'); btn.disabled = true; btn.textContent = tr('بنجهز كارتك…', 'Making your card…');
    if (state.demo) { state.token = 'demo-card'; state.card = { name, points: 0, stamps: 0, token: 'demo-card', membership_no: 'C0000001' }; closeSheet(); render(); return openQr(); }
    /* p_email keeps the call on the 5-arg overload; without it Postgres reports an ambiguous function */
    const r = await rpc('join_loyalty', { p_slug: state.slug, p_name: name, p_phone: phone, p_birthday: bday, p_email: email });
    if (!r.ok || !r.body || r.body.ok === false) {
      btn.disabled = false; btn.textContent = tr('اعمل الكارت', 'Get my card');
      err.hidden = false;
      err.textContent = (r.body && r.body.error === 'loyalty_off')
        ? tr('المطعم مش مفعّل الكارت دلوقتي', 'The card is off at this restaurant right now')
        : tr('مش قادرين نعمل الكارت، جرّب تاني', 'Could not make the card, try again');
      return;
    }
    state.token = r.body.token;
    LS.set('card_' + state.slug, state.token);
    await loadCard();
    closeSheet(); render(); openQr();
  };
}

function openQr() {
  const c = state.card || {}, loy = state.site.loyalty || {}, goal = loy.stamp_goal || 8;
  sheet({
    title: tr('كود الكارت', 'Your card code'),
    sub: tr('خلي الكاشير يمسح الكود عشان يحسب نقاطك.', 'Staff scan this to add your points.'),
    body: `<div class="pass-mini">
        <div><div class="b">${esc(state.lang === 'ar' ? state.rest.name_ar : state.rest.name_en)}</div><div class="n">${esc(c.name || '')}</div></div>
        <div class="v"><b>${c.points || 0}</b><span>${tr('نقطة', 'points')}</span></div>
        <div class="v"><b>${c.stamps || 0}/${goal}</b><span>${tr('أختام', 'stamps')}</span></div>
      </div>
      <div class="qr-wrap"><div class="qr-box" id="qrBox"></div><div class="qr-meta">${esc(c.membership_no || '')}</div></div>
      ${IS_IOS
        ? `<p class="keep-note">${tr('اعرض الكود ده عند الكاشير وهو بيحسبلك الختم.', 'Show this code at the counter and they add your stamp.')}</p>
           <p class="keep-note small">${tr('الكارت محفوظ في الصفحة دي — ضيفها للشاشة الرئيسية من زرار المشاركة عشان ترجعله بسرعة.', 'The card lives on this page — add the page to your Home Screen from Share so you can come back to it.')}</p>
           <p class="keep-note tiny">${tr('محفظة آبل قريبًا.', 'Apple Wallet is coming.')}</p>`
        : `<button class="gwallet" id="walletBtn" type="button" style="margin-block-start:14px">${I.gpay} ${tr('أضف الكارت لمحفظة جوجل', 'Add to Google Wallet')}</button>`}
      <div class="sheet-actions">
        <a class="btn ghost" id="qrOpen" href="${cardURL(state.token)}">${tr('افتح الكارت', 'Open my card')}</a>
        <button class="btn ghost" id="qrCopy" type="button">${tr('انسخ اللينك', 'Copy link')}</button>
      </div>`
  });
  const box = $('#qrBox');
  if (window.QRCode && box) new window.QRCode(box, { text: state.token || '', width: 196, height: 196, correctLevel: window.QRCode.CorrectLevel.M, colorDark: '#1c1c1e', colorLight: '#ffffff' });
  const wb = $('#walletBtn');
  if (wb) wb.onclick = () => { closeSheet(); setTimeout(openWallet, 260); };
  $('#qrCopy').onclick = () => copyText(baseDir() + cardURL(state.token).replace(/^\.\//, ''));
}

/* --------------------------------------------- wallet pass (3D + saving) */
async function walletSaveLink(token) {
  try {
    const r = await fetch(`${CFG.url}/functions/v1/wallet-pass`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.key, Authorization: 'Bearer ' + CFG.key },
      body: JSON.stringify({ token })
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) return { ok: false, status: r.status, error: (j && (j.error || j.message)) || ('HTTP ' + r.status) };
    if (!j || !j.saveUrl) return { ok: false, status: r.status, error: 'no_save_url' };
    return { ok: true, link: j.saveUrl, objectId: j.objectId || '' };
  } catch (e) {
    return { ok: false, status: 0, error: 'network' };
  }
}

/* the hand-off: a real link the browser opens itself, plus a QR for a phone,
   so the page never closes under the guest and the reason is always visible */
function walletHandoff(res) {
  const isPhone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (!res.ok) {
    sheet({
      title: tr('محفظة جوجل مش راضية تضيف الكارت', 'Google Wallet did not accept the pass'),
      sub: tr('الكارت نفسه سليم — جوجل هو اللي رافض.', 'The pass is fine; Google is the one refusing.'),
      body: `<div class="err-box">
          <b>${tr('الرد من جوجل', 'Google answered')}: <span dir="ltr">${esc(res.error)}</span></b>
          <p>${tr('لو الرد عن حساب تجريبي أو صلاحية نشر، ده إعداد في حساب صاحب المطعم على محفظة جوجل — مش حاجة في الكارت.', 'If it mentions a test account or publishing access, that is a setting on the restaurant owner’s Google Wallet account, not the pass.')}</p>
        </div>
        <div class="sheet-actions">
          <button class="btn primary" id="wRetry" type="button">${tr('جرّب تاني', 'Try again')}</button>
          <button class="btn ghost" id="wClose" type="button">${tr('قفل', 'Close')}</button>
        </div>`
    });
    $('#wClose').onclick = closeSheet;
    $('#wRetry').onclick = () => { closeSheet(); setTimeout(openWallet, 200); };
    return;
  }
  sheet({
    title: tr('كارتك جاهز لمحفظة جوجل', 'Your pass is ready for Google Wallet'),
    sub: isPhone
      ? tr('اضغط الزرار — جوجل هيسألك تأكيد الإضافة.', 'Tap the button; Google asks you to confirm.')
      : tr('افتح اللينك على موبايلك، أو امسح الكود.', 'Open the link on your phone, or scan the code.'),
    body: `<a class="btn primary block" id="wGo" href="${esc(res.link)}" target="_blank" rel="noopener">${I.gpay} ${tr('افتح محفظة جوجل', 'Open Google Wallet')}</a>
      <p class="hint" style="text-align:center">${tr('بيفتح في تاب جديد — الصفحة دي بتفضل مكانها.', 'Opens in a new tab; this page stays where it is.')}</p>
      <div class="qr-wrap">
        <div class="qr-box" id="wQr"></div>
        <div class="qr-meta">${tr('امسح الكود بكاميرا الموبايل', 'Scan with the phone camera')}</div>
      </div>
      <div class="sheet-actions">
        <button class="btn ghost" id="wCopy" type="button">${tr('انسخ اللينك', 'Copy the link')}</button>
        <button class="btn ghost" id="wDone" type="button">${tr('قفل', 'Close')}</button>
      </div>
      <p class="hint">${tr('لو جوجل قال إن الكارت مش متاح للحساب ده: الحساب لازم يتضاف كحساب تجريبي عند صاحب المطعم لحد ما جوجل تدّي صلاحية النشر.', 'If Google says the pass is not available for this account, the account has to be added as a test account on the restaurant owner’s Wallet issuer until Google grants publishing access.')}</p>`
  });
  const q = $('#wQr');
  if (window.QRCode && q) new window.QRCode(q, { text: res.link, width: 168, height: 168, correctLevel: window.QRCode.CorrectLevel.L, colorDark: '#1c1c1e', colorLight: '#ffffff' });
  $('#wCopy').onclick = () => copyText(res.link);
  $('#wDone').onclick = closeSheet;
}

function openWallet() {
  const c = state.card || {}, loy = state.site.loyalty || {}, goal = loy.stamp_goal || 8;
  const rest = state.rest;
  const color = rest.primary_color || '#1c1c1e';

  sheet({ title: tr('بنبني كارتك', 'Building your pass'), sub: '', body: `<div class="building"><div class="bar"><i></i></div><p>${tr('بنجهز الكارت…', 'Building your pass…')}</p></div>` });

  setTimeout(() => {
    $('#sheetTitle').textContent = tr('كارتك جاهز', 'Your pass is ready');
    $('#sheetSub').textContent = tr('ضيفه على محفظة جوجل — يفضل معاك على الموبايل.', 'Add it to Google Wallet and keep it on your phone.');
    $('#sheetBody').innerHTML = `
      <div class="wallet-stage" id="stage">
        <div class="pass3d" id="pass3d" style="--pcolor:${esc(color)}">
          <div class="p-top">
            <span class="lg">${rest.logo_url ? `<img src="${esc(rest.logo_url)}" alt="">` : esc((rest.name_ar || 'S').charAt(0))}</span>
            <span class="nm">${esc(state.lang === 'ar' ? rest.name_ar : rest.name_en)}</span>
            <span class="st">${tr('أختام', 'STAMPS')}<b>${c.stamps || 0}/${goal}</b></span>
          </div>
          ${rest.cover_url ? `<div class="p-cover"><img src="${esc(rest.cover_url)}" alt=""></div>` : ''}
          <div class="p-body">
            <div class="rw">${esc(loy.stamp_reward_ar || tr('مكافأة', 'Reward'))} · ${goal} ${tr('أختام', 'stamps')}</div>
            <div class="p-dots">${Array.from({ length: Math.min(goal, 10) }).map((_, i) => `<i class="${i < (c.stamps || 0) ? 'on' : ''}"></i>`).join('')}</div>
            <div class="p-qr" id="pQr"></div>
            <div class="p-foot">${esc(c.name || '')} · ${esc(c.membership_no || '')}</div>
          </div>
        </div>
      </div>
      ${IS_IOS
        ? `<p class="keep-note">${tr('الكارت ده محفوظ في الصفحة، وبالكود اللي عليه الكاشير بيحسبلك الختم.', 'This card lives on this page; the code on it is what the counter scans.')}</p>
           <p class="keep-note tiny">${tr('محفظة آبل قريبًا.', 'Apple Wallet is coming.')}</p>`
        : `<button class="gwallet" id="gwalletBtn" type="button" style="margin-block-start:16px">${I.gpay} ${tr('أضف لمحفظة جوجل', 'Add to Google Wallet')}</button>
           <p class="hint" style="text-align:center">${tr('بيفتح على محفظة جوجل.', 'Opens in Google Wallet.')}</p>`}`;

    const q = $('#pQr');
    if (window.QRCode && q) new window.QRCode(q, { text: state.token || '', width: 120, height: 120, correctLevel: window.QRCode.CorrectLevel.M, colorDark: '#1c1c1e', colorLight: '#ffffff' });

    // 3D tilt: pointer + device motion, spring back when idle
    const el = $('#pass3d'), stage = $('#stage');
    let raf = null, tx = 0, ty = 0, cx = 0, cy = 0;
    const loop = () => {
      cx += (tx - cx) * 0.12; cy += (ty - cy) * 0.12;
      el.style.transform = `rotateX(${(-cy).toFixed(2)}deg) rotateY(${cx.toFixed(2)}deg) translateZ(0)`;
      raf = (Math.abs(tx - cx) > .05 || Math.abs(ty - cy) > .05) ? requestAnimationFrame(loop) : null;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
    const move = e => {
      const r = stage.getBoundingClientRect();
      const p = e.touches ? e.touches[0] : e;
      tx = ((p.clientX - r.left) / r.width - .5) * 22;
      ty = ((p.clientY - r.top) / r.height - .5) * 16;
      kick();
    };
    stage.addEventListener('pointermove', move);
    stage.addEventListener('touchmove', move, { passive: true });
    stage.addEventListener('pointerleave', () => { tx = 0; ty = 0; kick(); });
    stage.addEventListener('touchend', () => { tx = 0; ty = 0; kick(); });
    window.addEventListener('deviceorientation', e => {
      if (e.gamma == null) return;
      tx = Math.max(-18, Math.min(18, e.gamma * .6));
      ty = Math.max(-14, Math.min(14, ((e.beta || 0) - 40) * .3));
      kick();
    }, { passive: true });

    const gw = $('#gwalletBtn');
    if (gw) gw.onclick = async () => {
      const btn = $('#gwalletBtn');
      if (!state.token) return toast(tr('اعمل كارت المطعم الأول', 'Get your loyalty card first'));
      btn.disabled = true;
      btn.innerHTML = tr('بنجهز اللينك…', 'Preparing the link…');
      const res = await walletSaveLink(state.token);
      btn.disabled = false;
      btn.innerHTML = `${I.gpay} ${tr('أضف لمحفظة جوجل', 'Add to Google Wallet')}`;
      /* never navigate away from the page: open the hand-off sheet instead */
      walletHandoff(res);
    };
  }, 1050);
}

/* ----------------------------------------------------------------- sheets */
function sheet({ title, sub = '', body }) {
  $('#sheetTitle').textContent = title;
  $('#sheetSub').textContent = sub;
  $('#sheetBody').innerHTML = body;
  const scrim = $('#scrim'), sh = $('#sheet');
  scrim.hidden = false; sh.hidden = false;
  requestAnimationFrame(() => { scrim.classList.add('open'); sh.classList.add('open'); });
  document.body.classList.add('locked');
  $('#sheetX').onclick = closeSheet;
  scrim.onclick = closeSheet;
  sh.scrollTop = 0;
}
function closeSheet() {
  const scrim = $('#scrim'), sh = $('#sheet');
  scrim.classList.remove('open'); sh.classList.remove('open');
  document.body.classList.remove('locked');
  setTimeout(() => { scrim.hidden = true; sh.hidden = true; }, 250);
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

(function wireDrag() {
  const sh = $('#sheet');
  let start = 0, dy = 0, on = false;
  sh.addEventListener('touchstart', e => {
    if (e.target.closest('input,textarea,button,a')) return;
    if (sh.scrollTop > 0) return;
    start = e.touches[0].clientY; on = true; dy = 0; sh.style.transition = 'none';
  }, { passive: true });
  sh.addEventListener('touchmove', e => {
    if (!on) return;
    dy = e.touches[0].clientY - start;
    if (dy > 0) sh.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  sh.addEventListener('touchend', () => {
    if (!on) return;
    on = false; sh.style.transition = ''; sh.style.transform = '';
    if (dy > 90) closeSheet();
  });
})();

function dead(title, text) {
  /* a dead end is a plain centred card, never a grid cell: the page grid is
     built for the live layout and would push this into one column */
  const p = $('#page');
  p.style.display = 'block';
  p.innerHTML = `<div class="dead"><h1>${esc(title)}</h1><p>${esc(text)}</p></div>`;
}

addEventListener('scroll', () => {
  const img = $('#coverImg'); if (!img) return;
  const y = Math.min(window.scrollY || 0, 200);
  img.style.transform = `scale(1.04) translateY(${y * 0.1}px)`;
}, { passive: true });

boot();
