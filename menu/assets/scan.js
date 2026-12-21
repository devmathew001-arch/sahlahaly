/* Sahlahaly Menu — staff loyalty scanner (needs a signed-in staff session) */
import * as L from './lib.js?v=55';

const { ic, esc, money, num, t, tr, ago } = L;
const app = document.getElementById('app');
let rid = null, cur = 'EGP';

const whenText = (v) => {
  if (!v) return '—';
  const s = (Date.now() - new Date(v).getTime()) / 1000;
  if (s < 60) return 'دلوقتي';
  if (s < 3600) return 'قبل ' + Math.max(1, Math.floor(s / 60)) + ' دقيقة';
  if (s < 86400) return 'قبل ' + Math.floor(s / 3600) + ' ساعة';
  return 'قبل ' + Math.floor(s / 86400) + ' يوم';
};

async function boot() {
  L.setLang('ar');
  L.initChrome();
  if (!L.getSession()) {
    app.innerHTML = `<div class="sc-card" style="max-width:520px;margin:10vh auto;text-align:center">
      <div class="sc-empty"><b style="display:block;font-size:17px;margin-bottom:6px">${t('signin')}</b>
      سجّل دخول بحساب الموظف الأول عشان تسجل نقاط وأختام.</div>
      <a class="sc-btn" style="margin-top:14px;text-decoration:none" href="./index.html">${t('signin')}</a></div>`;
    return;
  }
  const r = await L.api.rpc('my_restaurants');
  if (!r.ok || !r.body?.length) {
    app.innerHTML = `<div class="sc-card"><div class="sc-empty">مفيش مطعم على الحساب ده</div></div>`;
    return;
  }
  rid = r.body[0].restaurant_id;
  const rest = await L.api.one('restaurants', { id: `eq.${rid}`, select: 'name_ar,currency,logo_url,primary_color,accent_color' });
  cur = rest.currency || 'EGP';
  if (rest.primary_color) {
    document.documentElement.style.setProperty('--sc-acc', rest.primary_color);
    document.documentElement.style.setProperty('--sc-soft', '#f8efdb');
  }
  const today = new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
  app.innerHTML = `
    <header class="sc-top">
      <div class="sc-brand">
        ${rest.logo_url ? `<img src="${esc(rest.logo_url)}" alt="" onerror="this.style.display='none'">` : `<span class="sc-logo">${esc(String(rest.name_ar || 'س').trim().slice(0, 1))}</span>`}
        <div><b>${esc(rest.name_ar)}</b><span class="sc-sub">سكانر الولاء · تسجيل الأختام والنقاط</span></div>
      </div>
      <a class="sc-link" href="./app.html">${ic('grid')} ${t('overview')}</a>
    </header>
    <div class="sc-grid">
      <section class="sc-card">
        <div class="sc-card-h">
          <h2>امسح كارت العميل</h2>
          <span class="sc-hint">الكاميرا أو رقم الموبايل، وبعدها تسجّل الختم أو الشراء.</span>
        </div>
        <button class="sc-target" id="cam">
          <span class="sc-ring">${ic('scan')}</span>
          <b>افتح الكاميرا</b>
          <small>وجّه الكاميرا على كود العميل</small>
        </button>
        <div class="sc-manual">
          <label for="q">أو اكتب رقم الموبايل أو رقم الكارت</label>
          <div class="sc-row">
            <input id="q" placeholder="01xxxxxxxxx أو M429722" autocomplete="off" inputmode="text">
            <button class="sc-btn" id="find">${ic('search')} ${t('search')}</button>
          </div>
        </div>
        <div id="result" class="sc-result"></div>
      </section>
      <aside class="sc-card sc-side">
        <div class="sc-card-h">
          <h2>أختام النهارده</h2>
          <span class="sc-sub">${today}</span>
        </div>
        <div class="sc-big"><b id="todayCount">…</b><span>ختم النهارده</span></div>
        <div class="sc-totals">
          <div><b id="todayPeople">…</b><span>عميل</span></div>
          <div><b id="todayLast">…</b><span>آخر ختم</span></div>
        </div>
      </aside>
    </div>
    <section class="sc-card sc-table-card">
      <div class="sc-card-h">
        <h2>آخر الأختام</h2>
        <span class="sc-sub">آخر ٢٠ ختم على مستوى المطعم</span>
      </div>
      <div class="sc-tb-wrap">
        <table class="sc-tb">
          <thead><tr><th>العميل</th><th>المصدر</th><th>الوقت</th></tr></thead>
          <tbody id="todayList"><tr><td colspan="3" class="sc-empty">بيتحمّل…</td></tr></tbody>
        </table>
      </div>
    </section>`;
  const q = document.getElementById('q');
  const doFind = () => find(q.value.trim());
  document.getElementById('find').onclick = doFind;
  q.onkeydown = e => { if (e.key === 'Enter') doFind(); };
  document.getElementById('cam').onclick = startCamera;
  loadToday();
}

/* what staff want over a shift: today's totals and the last stamps with names */
async function loadToday() {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const countEl = document.getElementById('todayCount');
  const peopleEl = document.getElementById('todayPeople');
  const lastEl = document.getElementById('todayLast');
  const listEl = document.getElementById('todayList');
  let todayRows = [], lastRows = [];
  try {
    todayRows = await L.api.sel('stamp_transactions', {
      restaurant_id: `eq.${rid}`, kind: 'eq.earn',
      created_at: `gte.${start.toISOString()}`,
      select: 'created_at,delta,customer_id,order_id', order: 'created_at.desc', limit: 200
    }) || [];
  } catch (e) { todayRows = []; }
  try {
    lastRows = await L.api.sel('stamp_transactions', {
      restaurant_id: `eq.${rid}`, kind: 'eq.earn',
      select: 'created_at,delta,customer_id', order: 'created_at.desc', limit: 20
    }) || [];
  } catch (e) { lastRows = []; }
  const total = todayRows.reduce((a, b) => a + Number(b.delta || 1), 0);
  const people = new Set(todayRows.map(x => x.customer_id).filter(Boolean)).size;
  if (countEl) countEl.textContent = num(total);
  if (peopleEl) peopleEl.textContent = num(people);
  if (lastEl) lastEl.textContent = lastRows.length ? whenText(lastRows[0].created_at) : '—';
  const ids = [...new Set(lastRows.map(x => x.customer_id).filter(Boolean))].slice(0, 20);
  const names = {};
  if (ids.length) {
    try {
      const cs = await L.api.sel('customers', { id: `in.(${ids.join(',')})`, select: 'id,name,phone' }) || [];
      cs.forEach(x => { names[x.id] = x; });
    } catch (e) {}
  }
  if (!listEl) return;
  if (!lastRows.length) { listEl.innerHTML = `<tr><td colspan="3"><div class="sc-empty">لسه مفيش أختام مسجلة</div></td></tr>`; return; }
  listEl.innerHTML = lastRows.map(x => {
    const nm = names[x.customer_id] || {};
    const who = nm.name || nm.phone || 'عميل';
    const src = x.order_id ? 'طلب #' + esc(String(x.order_id).slice(0, 8)) : 'ختم يدوي';
    return `<tr>
      <td><div class="c-who"><span class="sc-av">${esc(String(who).trim().slice(0, 1))}</span>
        <span>${esc(who)}</span><span class="sc-plus">+${num(x.delta || 1)}</span></div></td>
      <td class="c-src">${src}</td>
      <td class="c-when">${whenText(x.created_at)}</td>
    </tr>`;
  }).join('');
}

/* the newest thing that happened on the card: a point or a stamp */
function lastAt(body) {
  const times = []
    .concat((body.points_history || []).map(h => h.created_at))
    .concat((body.stamps_history || []).map(h => h.created_at))
    .concat(body.last_stamp_at ? [body.last_stamp_at] : [])
    .filter(Boolean).sort();
  return times.length ? times[times.length - 1] : null;
}

async function find(query) {
  const box = document.getElementById('result');
  if (!query) return;
  box.innerHTML = `<div class="skel" style="height:60px"></div>`;
  const r = await L.api.rpc('staff_customer', { p_restaurant: rid, p_query: query });
  if (!r.ok || r.body?.ok === false) {
    box.innerHTML = `<div class="card flat card-pad"><div class="empty">${ic('alert')}
      <b>${r.body?.error === 'not_found' ? 'مفيش عميل بالكود ده' : t('error')}</b>
      <p>${esc(r.body?.error || '')}</p>
      <a class="btn sm" href="./site.html#/r/x" style="display:none"></a></div></div>`;
    return;
  }
  const c = r.body.customer, card = r.body.card;
  box.innerHTML = `
    <div class="card flat card-pad stack" style="gap:12px">
      <div class="spread">
        <div><b>${esc(c.name)}</b><div class="cell-sub mono">${esc(c.phone)} · ${esc(c.membership_no)}</div>
          <div class="cell-sub" style="margin-top:6px">
            ${tr('آخر ختم/عملية على الكارت', 'Last stamp/activity on the card')}:
            <b>${lastAt(r.body) ? ago(lastAt(r.body)) : tr('لسه مفيش', 'none yet')}</b>
            · ${num(c.stamps)} ${t('stamps')}
          </div>
        </div>
        <span class="badge accent">${num(c.points)} ${t('points')} · ${num(c.stamps)} ${t('stamps')}</span>
      </div>
      <div class="f2">
        <div class="field"><label>${t('amount')} (${cur})</label><input id="amt" type="number" placeholder="250" autofocus></div>
        <div class="field"><label>${t('record_purchase')}</label>
          <button class="btn primary" id="rec">${ic('plus')} ${t('record_purchase')}</button></div>
      </div>
      <div class="row" style="gap:8px">
        <button class="btn primary" id="stamp">${ic('plus')} ${tr('ختم واحد', 'One stamp')}</button>
        <button class="btn sm" data-redeem>${ic('gift')} ${t('redeem')}</button>
        <button class="btn sm" data-verify>${ic('check')} ${t('verify_code')}</button>
      </div>
      <div class="t-wrap" style="max-height:200px"><table><tbody>
        ${(r.body.points_history || []).map(h => `<tr><td class="mono">${h.delta > 0 ? '+' : ''}${h.delta}</td>
          <td class="small">${esc(h.reason || h.kind)}</td><td class="cell-sub">${L.ago(h.created_at)}</td></tr>`).join('')}
      </tbody></table></div>
    </div>`;
  document.getElementById('rec').onclick = async () => {
    const amt = Number(document.getElementById('amt').value);
    if (!amt) return L.toast(t('amount'), 'bad');
    const key = 'scan-' + card.token + '-' + Math.round(amt * 100) + '-' + Math.floor(Date.now() / 1000);
    const res = await L.api.rpc('record_purchase', { p_token: card.token, p_amount: amt, p_idempotency: key });
    if (!res.ok || res.body?.ok === false) return L.toast(res.body?.error || t('error'), 'bad');
    L.toast(`+${res.body.points_earned} ${t('points')} · +${res.body.stamps_earned} ${t('stamps')}`);
    find(query);
  };
  document.getElementById('stamp').onclick = async (ev) => {
    const b = ev.currentTarget;
    if (!confirm(tr('تضيف ختم واحد لـ ' + c.name + '؟', 'Add one stamp for ' + c.name + '?'))) return;
    b.disabled = true;
    /* one tap, one stamp: the key is the token plus a per-action nonce, so a
       double tap on the same action cannot land twice */
    const key = 'stamp-' + card.token + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    const res = await L.api.rpc('add_stamp', { p_token: card.token, p_idempotency: key });
    b.disabled = false;
    if (!res.ok || res.body?.ok === false) return L.toast(res.body?.error || t('error'), 'bad');
    L.toast(tr('الختم اتضاف: ' + res.body.stamps + ' من ' + res.body.stamp_goal, 'Stamp added: ' + res.body.stamps + ' of ' + res.body.stamp_goal));
    find(query);
  };
  box.querySelector('[data-redeem]').onclick = () => openRedeem(card.token, query);
  box.querySelector('[data-verify]').onclick = () => openVerify(query);
}

async function openRedeem(token, query) {
  const r = await L.api.rpc('card_by_token', { p_token: token });
  const rewards = (r.body?.rewards || []);
  const m = L.modal({
    title: t('redeem'),
    body: `<div class="stack" style="gap:10px">${rewards.map(w => `
      <div class="spread card flat card-pad">
        <div><b class="small">${esc(w.name_ar)}</b><div class="cell-sub">${num(w.points_cost)} ${t('points')}</div></div>
        <button class="btn sm primary" data-r="${w.id}">${t('redeem')}</button></div>`).join('') || `<p class="muted">مفيش مكافآت</p>`}</div>`,
    footer: `<button class="btn" data-x2>${t('close')}</button>`
  });
  m.el.querySelector('[data-x2]').onclick = m.close;
  m.el.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => {
    const key = 'rd-' + token + '-' + b.dataset.r + '-' + Math.floor(Date.now() / 1000);
    const res = await L.api.rpc('redeem_reward', { p_token: token, p_reward: b.dataset.r, p_idempotency: key });
    if (!res.ok || res.body?.ok === false) return L.toast(res.body?.error || t('error'), 'bad');
    m.close();
    const done = L.modal({ title: t('redeem'), body: `<div class="empty">${ic('check')}<b>${esc(res.body.code)}</b>
      <p>${esc(res.body.reward || '')}</p></div>`, footer: `<button class="btn primary" data-ok>${t('ok')}</button>` });
    done.el.querySelector('[data-ok]').onclick = () => { done.close(); find(query); };
  });
}

function openVerify(query) {
  const m = L.modal({
    title: t('verify_code'),
    body: `<div class="field"><label>${t('code')}</label><input id="code" placeholder="A1B2C3D4" style="text-transform:uppercase"></div>`,
    footer: `<button class="btn" data-x2>${t('cancel')}</button><button class="btn primary" data-ok>${t('verify_code')}</button>`
  });
  m.el.querySelector('[data-x2]').onclick = m.close;
  m.el.querySelector('[data-ok]').onclick = async () => {
    const code = m.el.querySelector('#code').value.trim();
    const res = await L.api.rpc('verify_redemption', { p_code: code });
    if (!res.ok || res.body?.ok === false) return L.toast(res.body?.error || t('error'), 'bad');
    L.toast(`${res.body.customer} ✓`);
    m.close(); find(query);
  };
}

async function startCamera() {
  const box = document.getElementById('result');
  box.innerHTML = `<div class="card flat card-pad"><video id="v" style="width:100%;border-radius:12px" playsinline></video>
    <p class="small muted" style="margin-top:8px">وجّه الكاميرا على كود العميل</p></div>`;
  const v = document.getElementById('v');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    v.srcObject = stream; v.play();
    if (!('BarcodeDetector' in window)) {
      box.insertAdjacentHTML('beforeend', `<p class="small muted">المتصفح ده مش بيدعم قراءة QR — استخدم البحث بالرقم.</p>`);
      return;
    }
    const det = new window.BarcodeDetector({ formats: ['qr_code'] });
    const tick = async () => {
      try {
        const codes = await det.detect(v);
        if (codes.length) {
          stream.getTracks().forEach(t2 => t2.stop());
          const val = codes[0].rawValue || '';
          const m = val.match(/[?&]t=([^&]+)/) || val.match(/#\/c\/([^?&]+)/);
          document.getElementById('q').value = m ? m[1] : val;
          find(document.getElementById('q').value);
          return;
        }
      } catch {}
      requestAnimationFrame(tick);
    };
    tick();
  } catch { box.innerHTML = `<div class="empty">${ic('alert')}<b>الكاميرا مش متاحة</b></div>`; }
}

boot();
