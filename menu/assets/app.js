/* Sahlahaly Menu — dashboard shell + router */
import * as L from './lib.js?v=63';
import { state, VIEWS } from './views.js?v=31';

const $ = s => document.querySelector(s);

/* owner-only screens: a staff login gets the operational screens, not the
   money, the people list or the account settings */
const OWNER_ONLY = new Set(['team', 'settings', 'analytics', 'audit', 'publishing']);
const isOwner = () => (state.role || 'owner') === 'owner';
const nav = $('#nav');

/* feature: a nav entry only exists when the plan carries that feature */
const NAV = [
  { group: 'manage', items: [
    { id: 'overview', icon: 'grid' }, { id: 'orders', icon: 'bag', badge: true, feature: 'orders' },
    { id: 'kitchen', icon: 'flame', badge: true, feature: 'orders' },
    { id: 'tables', icon: 'table', feature: 'menu' },
    { id: 'menu', icon: 'book', feature: 'menu' }, { id: 'offers', icon: 'tag', feature: 'offers' },
    { id: 'publishing', icon: 'globe', feature: 'menu' },
    { id: 'qrcodes', icon: 'qr', feature: 'menu' },
    { id: 'inventory', icon: 'box', feature: 'inventory' } ] },
  { group: 'grow', items: [
    { id: 'loyalty', icon: 'card', feature: 'loyalty_card' }, { id: 'customers', icon: 'users' },
    { id: 'analytics', icon: 'chart', feature: 'analytics' },
    { id: 'reviews', icon: 'star' } ] },
  { group: 'account', items: [
    { id: 'team', icon: 'team' },
    { id: 'settings', icon: 'cog' }, { id: 'audit', icon: 'history' } ] }
];

function renderNav() {
  const feats = state.features || [];
  nav.innerHTML = NAV.map(g => {
    const items = g.items.filter(i => L.hasFeature(feats, i.feature) && !(OWNER_ONLY.has(i.id) && !isOwner()));
    if (!items.length) return '';
    return `
    <div class="nav-label">${L.t(g.group)}</div>
    ${items.map(i => `<a href="#/${i.id}" data-nav="${i.id}">${L.ic(i.icon)}<span>${L.t(i.id)}</span>
      ${i.badge ? `<span class="pill hide" data-badge="${i.id}">0</span>` : ''}</a>`).join('')}`;
  }).join('');
}

function currentRoute() {
  const h = (location.hash || '#/overview').replace(/^#\//, '').split('?')[0];
  return VIEWS[h] ? h : 'overview';
}

export function setBadge(id, n) {
  const b = document.querySelector(`[data-badge="${id}"]`);
  if (!b) return;
  b.textContent = n > 99 ? '99+' : n;
  b.classList.toggle('hide', !n);
}

async function route() {
  const id = currentRoute();
  /* a view whose feature is not in the plan is not reachable, even by link */
  const v0 = VIEWS[id];
  if (OWNER_ONLY.has(id) && !isOwner()) { location.hash = '#/overview'; return; }
  if (v0 && v0.feature && !L.hasFeature(state.features || [], v0.feature)) {
    if (id !== 'overview') { location.hash = '#/overview'; return; }
  }
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === id));
  const v = VIEWS[id];
  $('#pageTitle').textContent = L.t(id);
  $('#pageCrumb').textContent = L.t(v.group || 'manage');
  $('#side').classList.remove('open');
  document.querySelector('.side-scrim')?.remove();
  const host = $('#view');
  host.innerHTML = `<div class="grid g4">${'<div class="skel" style="height:96px"></div>'.repeat(4)}</div>`;
  try {
    await v.render(host);
  } catch (e) {
    host.innerHTML = `<div class="card card-pad"><div class="empty">${L.ic('alert')}
      <b>${L.t('error')}</b><p>${L.esc(e.message || '')}</p>
      <button class="btn" onclick="location.reload()">${L.t('retry')}</button></div></div>`;
  }
}

async function boot() {
  L.initChrome();
  if (!L.getSession()) {
    $('#pageTitle').textContent = (document.documentElement.lang === 'en' ? 'Enter your system' : 'ادخل نظامك');
    $('#view').innerHTML = '<div class="card card-pad"><div class="empty"><b>' + (document.documentElement.lang === 'en' ? 'Enter your system' : 'ادخل نظامك') + '</b>'
      + '<p>' + (document.documentElement.lang === 'en' ? 'Sign in to open your restaurant.' : 'سجّل دخولك وافتح مطعمك.') + '</p>'
      + '<button class="btn primary" id="szGate">' + (document.documentElement.lang === 'en' ? 'Sign in' : 'ادخل نظامك') + '</button></div></div>';
    var gate = function () {
      if (window.szEnterSystem) { window.szEnterSystem({ onDone: function () { location.reload(); } }); return; }
      location.href = './index.html?pw=1';
    };
    $('#szGate').onclick = gate;
    setTimeout(gate, 60);
    return;
  }
  if (L.isDemo()) {
    const st = document.createElement('style');
    st.textContent = '.demo-ribbon{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 14px;padding:10px 14px;border-radius:14px;' +
      'background:linear-gradient(90deg,rgba(193,97,58,.12),rgba(138,59,34,.06));border:1px solid rgba(193,97,58,.28);font-size:13px;color:var(--ink)}' +
      '.demo-ribbon b{background:#C1613A;color:#fff;padding:3px 9px;border-radius:99px;font-size:11.5px;letter-spacing:.2px}' +
      '.demo-ribbon span{color:var(--muted)}.demo-ribbon a{font-weight:800;color:#C1613A;text-decoration:none;white-space:nowrap}' +
      '.demo-ribbon a[data-demo-reset]{margin-inline-start:auto}';
    document.head.appendChild(st);
    const bar = document.createElement('div');
    bar.className = 'demo-ribbon';
    bar.innerHTML = '<b>' + (document.documentElement.lang === 'en' ? 'Demo' : 'عرض تجريبي') + '</b>' +
      '<span>' + (document.documentElement.lang === 'en'
        ? 'A made-up restaurant on a real system. Place an order from its menu and it lands here.'
        : 'مطعم افتراضي على نظام حقيقي. اعمل أوردر من منيوه وهينزل هنا على طول.') + '</span>' +
      '<a href="#" data-demo-reset>' + (document.documentElement.lang === 'en' ? 'Clear my edits' : 'امسح تعديلاتي') + '</a>' +
      '<a href="/menu/index.html">' + (document.documentElement.lang === 'en' ? 'Back to the site' : 'ارجع للموقع') + '</a>';
    const reset = bar.querySelector('[data-demo-reset]');
    if (reset) reset.onclick = e => {
      e.preventDefault();
      try { localStorage.removeItem('shm:demo:local'); } catch {}
      location.reload();
    };
    const host = document.querySelector('.main');
    if (host) host.prepend(bar);
  }
  $('#btnTheme').innerHTML = L.getTheme() === 'dark' ? L.ic('sun') : L.ic('moon');
  $('#btnLang').innerHTML = `<span class="tiny" style="font-weight:800">${L.getLang() === 'ar' ? 'EN' : 'ع'}</span>`;
  $('#btnLogout').innerHTML = L.ic('logout');
  $('#btnScan').innerHTML = L.ic('scan');
  $('#menuBtn').innerHTML = L.ic('menu');
  $('#btnNewOrder').innerHTML = L.ic('plus') + `<span>${L.t('new_order')}</span>`;

  let mine = [];
  if (L.isDemo()) {
    /* the demo runs on the real demo tenant: orders placed on the customer menu
       arrive here on their own */
    state.rid = L.DEMO_RID;
    state.role = 'owner';
    mine = [{ restaurant_id: L.DEMO_RID, role: 'owner' }];
  } else {
    const r = await L.api.rpc('my_restaurants');
    if (!r.ok || !r.body?.length) {
      $('#view').innerHTML = `<div class="card card-pad"><div class="empty">${L.ic('alert')}
        <b>${L.t('error')}</b><p>No restaurant on this account.</p>
        <a class="btn primary" href="./index.html">${L.t('signup')}</a></div></div>`;
      return;
    }
    mine = r.body;
    state.rid = L.store.get('rid', mine[0].restaurant_id);
    if (!mine.some(x => x.restaurant_id === state.rid)) state.rid = mine[0].restaurant_id;
    L.store.set('rid', state.rid);
    state.role = (mine.find(x => x.restaurant_id === state.rid) || mine[0]).role;
  }
  state.restaurants = mine;
  const rest = await L.api.one('restaurants', { id: `eq.${state.rid}`, select: '*' });
  state.rest = rest;
  state.cur = rest.currency || 'EGP';
  state.features = await L.planFeatures(state.rid);
  /* the sidebar is built from the plan, so it is drawn after the plan is known */
  renderNav();
  document.documentElement.style.setProperty('--accent', rest.primary_color || '#8b5cf6');
  document.documentElement.style.setProperty('--accent-2', rest.accent_color || '#22d3ee');
  if (rest.logo_url) { $('#brandLogo').src = rest.logo_url; }
  else {
    const lg = $('#brandLogo');
    if (lg) {
      const sp = document.createElement('span');
      sp.textContent = String(rest.name_ar || 'س').trim().slice(0, 1);
      sp.style.cssText = 'width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:var(--accent-soft,#f4eefc);color:var(--accent,#7c3aed);font-weight:700;font-size:17px;flex:none';
      lg.replaceWith(sp);
    }
  }
  $('#brandName').textContent = rest.name_ar || 'Sahlahaly';
  $('#brandSub').textContent = rest.tagline || (document.documentElement.lang === 'en' ? (rest.address_note_en || rest.address_note) : rest.address_note) || L.t('menu_saas');
  $('#viewSite').innerHTML = L.ic('globe') + `<span>${L.t('view_site')}</span>`;
  $('#viewSite').onclick = () => window.open(L.publicSiteURL(rest.slug), '_blank');
  /* the trial-mode chip is gone: nothing on screen advertises a demo state */
  $('#btnBell').onclick = () => { location.hash = '#/notifications'; };
  document.title = `${rest.name_ar} — ${L.t('menu_saas')}`;

  await refreshCounts();
  route();
  window.addEventListener('hashchange', route);
  setInterval(refreshCounts, 60000);
}

export async function refreshCounts() {
  try {
    const [o, n] = await Promise.all([
      L.api.sel('orders', { restaurant_id: `eq.${state.rid}`, status: 'in.(new,preparing)', select: 'id' }),
      L.api.sel('notifications', { restaurant_id: `eq.${state.rid}`, is_read: 'eq.false', select: 'id' })
    ]);
    setBadge('orders', (o || []).length);
    /* notifications moved out of the sidebar: the bell in the top bar carries the count */
    const bell = document.querySelector('#bellCount');
    if (bell) {
      const c = (n || []).length;
      bell.textContent = c > 99 ? '99+' : c;
      bell.classList.toggle('hide', !c);
    }
  } catch {}
}

$('#btnTheme').onclick = () => {
  const next = L.getTheme() === 'dark' ? 'light' : 'dark';
  L.setTheme(next);
  $('#btnTheme').innerHTML = next === 'dark' ? L.ic('sun') : L.ic('moon');
};
$('#btnLang').onclick = () => { L.setLang(L.getLang() === 'ar' ? 'en' : 'ar'); location.reload(); };
$('#btnLogout').onclick = () => L.signOut();
$('#menuBtn').onclick = () => {
  const s = $('#side');
  s.classList.add('open');
  const scrim = document.createElement('div');
  scrim.className = 'side-scrim';
  scrim.onclick = () => { s.classList.remove('open'); scrim.remove(); };
  document.body.appendChild(scrim);
};
$('#btnScan').onclick = () => window.open(`./scan.html#/s/${state.rest.slug}`, '_blank');
$('#btnNewOrder').onclick = () => window.open(`./site.html#/r/${state.rest.slug}`, '_blank');

boot();

/* register the kitchen push worker early so the kitchen can ring with no tab open */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
  });
}
