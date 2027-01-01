/* Sahlahaly Menu — dashboard views (core) */
import * as L from './lib.js?v=63';
import { moreViews } from './views2.js?v=27';

export const state = { rid: null, role: null, rest: null, cur: 'EGP', restaurants: [] };
const { ic, t, tr, esc, money, num, dt, tm, ago, L: pick } = L;

/* ------------------------------------------------------------------ utils */
export function card(title, body, actions = '', cls = '') {
  return `<section class="card ${cls}">
    ${title ? `<div class="card-head"><h3>${esc(title)}</h3>${actions}</div>` : ''}
    ${body}</section>`;
}
export function kpi(label, value, icon, sub = '') {
  return `<div class="card kpi"><div class="k-top"><span class="k-lab">${esc(label)}</span>
    <span class="k-ico">${ic(icon)}</span></div>
    <div class="k-val">${value}</div>${sub ? `<div class="k-delta muted">${sub}</div>` : ''}</div>`;
}
export function emptyBox(title, body, action = '') {
  return `<div class="empty">${ic('sparkle')}<b>${esc(title || t('empty_title'))}</b>
    <p>${esc(body || t('empty_body'))}</p>${action}</div>`;
}
export const STATUS_BADGE = {
  new: 'warn', preparing: 'info', ready: 'ok', completed: 'accent', cancelled: 'bad'
};
export function orderBadge(s) { return `<span class="badge ${STATUS_BADGE[s] || ''} dot">${esc(t('st_' + s))}</span>`; }
export function typeLabel(v) { return t(v === 'dine_in' ? 'dine_in' : v === 'takeaway' ? 'takeaway' : 'delivery'); }

function fieldRow(label, value) {
  return `<div class="spread" style="padding:9px 0;border-bottom:1px solid var(--line)">
    <span class="muted small">${esc(label)}</span><b class="small" style="text-align:end">${value}</b></div>`;
}

/* a write that fails has to say why, in words the owner can act on */
function writeError(e) {
  const status = e && e.status;
  const msg = String((e && e.message) || '');
  if (status === 403 || /row-level security|permission denied/i.test(msg)) {
    return L.tr('الحساب ده مش مسموح له يعدّل المنيو. ادخل بحساب المالك.',
                'This account cannot edit the menu. Sign in as the owner.');
  }
  if (status === 401) return L.tr('الجلسة انتهت، سجّل دخول تاني.', 'Your session ended. Sign in again.');
  return msg || L.tr('مقدرتش أحفظ، جرّب تاني.', 'Could not save. Try again.');
}

async function analytics(days = 30) {
  const r = await L.api.rpc('analytics', { p_restaurant: state.rid, p_days: days });
  return r.ok ? r.body : {};
}

/* --------------------------------------------------------------- overview */

/* "customers" means people, not rows: anyone who ordered counts, card member or
   not. Same rule the customers screen uses, so the two never disagree. */
let _people = null;
async function peopleCount() {
  if (_people !== null) return _people;
  const key = v => String(v || '').replace(/\D/g, '').slice(-9);
  const [members, orders] = await Promise.all([
    L.api.sel('customers', { restaurant_id: `eq.${state.rid}`, select: 'phone', limit: 2000 }).catch(() => []),
    L.api.sel('orders', { restaurant_id: `eq.${state.rid}`, select: 'customer_phone', limit: 2000 }).catch(() => [])
  ]);
  const set = new Set();
  (members || []).forEach(r => { const k = key(r.phone); if (k) set.add(k); });
  (orders || []).forEach(r => { const k = key(r.customer_phone); if (k) set.add(k); });
  _people = set.size;
  return _people;
}
async function overview(host) {
  const [a, people] = await Promise.all([analytics(30), peopleCount()]);
  const cats = await L.api.sel('categories', { restaurant_id: `eq.${state.rid}`, select: 'id' });
  const setup = !cats || cats.length === 0;
  const daily = (a.daily || []).map(d => ({ label: dt(d.day, { month: 'numeric', day: 'numeric' }), value: d.revenue }));
  const top = (a.top_products || []).map(p => ({ label: p.name, value: p.revenue }));
  const types = [
    { label: t('dine_in'), value: a.by_type?.dine_in || 0 },
    { label: t('takeaway'), value: a.by_type?.takeaway || 0 },
    { label: t('delivery'), value: a.by_type?.delivery || 0 }
  ];
  const onboard = setup ? `<section class="card card-pad" style="border-color:var(--accent-line);background:linear-gradient(120deg,var(--accent-soft),transparent 60%);margin-bottom:18px">
    <div class="spread" style="align-items:flex-start;gap:16px">
      <div>
        <span class="badge accent">${ic('sparkle')} ${t('get_started')}</span>
        <h2 style="margin-top:10px">${t('empty_title')}</h2>
        <p class="muted small" style="margin-top:6px">${t('empty_body')}</p>
        <div class="row" style="gap:10px;margin-top:14px">
          <a class="btn primary sm" href="#/menu">${ic('layers')} ${t('category')}</a>
          <a class="btn sm" href="#/settings">${ic('cog')} ${t('settings')}</a>
          <a class="btn sm" href="#/qrcodes">${ic('qr')} ${t('qrcodes')}</a>
        </div>
      </div>
      <span class="avatar" style="width:56px;height:56px;border-radius:18px">${ic('sparkle')}</span>
    </div></section>` : '';
  host.innerHTML = `
  ${onboard}
  <div class="grid g4">
    ${kpi(t('revenue'), money(a.period?.today || 0, state.cur), 'trend', `${t('month')}: ${money(a.period?.month || 0, state.cur)}`)}
    ${kpi(t('order_count'), num(a.period?.today_orders || 0), 'bag', `${L.getLang() === 'en' ? '30 days' : '٣٠ يوم'}: ${num(a.totals?.orders || 0)}`)}
    ${kpi(t('customers_total'), num(Math.max(people || 0, a.customers?.total || 0)), 'users', `${t('members')}: ${num(a.loyalty?.members || 0)}`)}
    ${kpi(t('menu_views'), num(a.traffic?.menu_views || 0), 'eye', `${t('qr_scans')}: ${num(a.traffic?.qr_scans || 0)}`)}
  </div>
  <div class="grid g2 mt">
    ${card(t('daily_revenue'), `<div class="card-pad">${L.areaChart(daily)}</div>`,
      `<span class="badge">${a.totals?.orders || 0} ${t('order_count')}</span>`)}
    ${card(t('top_products'), `<div class="card-pad">${top.length ? L.barList(top, { currency: state.cur }) : emptyBox()}</div>`)}
  </div>
  <div class="grid g2 mt">
    ${card(t('recent_orders'), `<div class="t-wrap">${ordersTable(a.recent_orders || [], true)}</div>`,
      `<a class="btn sm" href="#/orders">${ic('arrow')} ${t('all')}</a>`)}
    <div class="stack">
      ${card(t('by_type'), `<div class="card-pad">${L.donutChart(types, { size: 160 })}</div>`)}
      ${card(t('loyalty_stats'), `<div class="card-pad stack" style="gap:10px">
        ${fieldRow(t('members'), num(a.loyalty?.members || 0))}
        ${fieldRow(t('points_issued'), num(a.points_issued || 0))}
        ${fieldRow(t('points_redeemed'), num(a.points_redeemed || 0))}
        ${fieldRow(t('rewards_redeemed'), num(a.rewards_redeemed || 0))}
      </div>`)}
    </div>
  </div>`;
}

function ordersTable(rows, compact = false) {
  if (!rows.length) return emptyBox();
  return `<table><thead><tr>
    <th>#</th><th>${t('customer')}</th><th>${t('type')}</th><th>${t('total')}</th><th>${t('status')}</th><th>${t('time')}</th>
  </tr></thead><tbody>${rows.map(o => `<tr data-order="${o.id}" style="cursor:pointer">
    <td class="mono">#${o.number}</td>
    <td><div class="cell-main">${esc(o.customer_name || '—')}</div>
      <div class="cell-sub">${o.table_label ? tableChip(o.table_label) : o.customer_phone ? esc(o.customer_phone) : (compact && o.items ? o.items + ' · ' + t('menu') : '')}</div>
      ${o.status === 'cancelled' && o.cancel_reason ? `<div class="cell-sub" style="color:var(--bad,#b42318)">${t('cancel_reason')}: ${esc(o.cancel_reason)}</div>` : ''}</td>
    <td><span class="badge">${typeLabel(o.type)}</span></td>
    <td class="num">${money(o.total, state.cur)}</td>
    <td>${orderBadge(o.status)}</td>
    <td class="cell-sub">${ago(o.created_at)}</td></tr>`).join('')}</tbody></table>`;
}

/* a table order has to say which table it came from, everywhere it appears */
function tableChip(label) {
  /* the label already reads "ترابيزة 1", so do not say the word twice */
  const text = String(label || '').trim();
  const named = /^(ترابيزة|طاولة|table)/i.test(text);
  return `<span class="badge" style="background:var(--accent-soft,#f4eefc);color:var(--accent);font-weight:700">${named ? esc(text) : t('table') + ' ' + esc(text)}</span>`;
}

/* changing status is a deliberate act, not a stray tap */
function confirmStatus(o, next) {
  return new Promise(resolve => {
    const m = L.modal({
      title: tr('تغيير حالة الطلب', 'Change the order status'),
      body: `<div class="stack" style="gap:12px;text-align:center;padding:6px 0">
        <p class="lead" style="margin:0">${tr('الطلب', 'Order')} <b class="mono">#${o.number}</b></p>
        <p class="row" style="justify-content:center;gap:10px;margin:0">${orderBadge(o.status)}${ic('arrow')}${orderBadge(next)}</p>
      </div>`,
      footer: `<button class="btn" data-no>${tr('رجوع', 'Back')}</button>
        <button class="btn primary" data-yes>${ic('check')} ${t('st_' + next)}</button>`
    });
    m.el.querySelector('[data-no]').onclick = () => { m.close(); resolve(false); };
    m.el.querySelector('[data-yes]').onclick = () => { m.close(); resolve(true); };
  });
}

/* ----------------------------------------------------------------- orders */
async function orders(host) {
  let filter = 'all';
  let sel = 0;
  let rows = [];
  let unbind = null;
  const stop = () => { if (unbind) { unbind(); unbind = null; } };
  window.addEventListener('hashchange', stop, { once: true });
  const draw = async () => {
    const q = { restaurant_id: `eq.${state.rid}`, select: '*', order: 'created_at.desc', limit: 120 };
    if (filter !== 'all') q.status = `eq.${filter}`;
    rows = await L.api.sel('orders', q);
    const counts = {};
    for (const s of ['new', 'preparing', 'ready', 'completed', 'cancelled']) counts[s] = rows.filter(r => r.status === s).length;
    host.innerHTML = `
      <div class="row" style="gap:8px;margin-bottom:16px">
        ${['all', 'new', 'preparing', 'ready', 'completed', 'cancelled'].map(f =>
          `<button class="chip ${filter === f ? 'on' : ''}" data-f="${f}">${f === 'all' ? t('all') : t('st_' + f)}${counts[f] !== undefined && filter === 'all' ? ` · ${counts[f]}` : ''}</button>`).join('')}
        <span class="grow"></span>
        <button class="btn sm" data-export>${t('export_excel')}</button>
        <button class="btn sm" data-keys title="${tr('اختصارات الكيبورد', 'Keyboard shortcuts')}">${ic('keyboard')}</button>
        <button class="btn sm" data-refresh>${ic('refresh')}</button>
      </div>
      ${card('', `<div class="t-wrap">${ordersTable(rows)}</div>`)}`;
    host.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filter = b.dataset.f; draw(); });
    host.querySelector('[data-refresh]').onclick = draw;
    host.querySelector('[data-export]').onclick = () => {
      const head = [t('order_no'), t('time'), t('status'), t('type'), t('table'), t('customer'), t('phone'),
        t('subtotal'), t('delivery_fee'), t('tax'), t('total'), t('cancel_reason')];
      const body = rows.map(r => [r.number, dt(r.created_at) + ' ' + tm(r.created_at), t('st_' + r.status),
        typeLabel(r.type), r.table_label || '', r.customer_name || '', r.customer_phone || '',
        r.subtotal, r.delivery_fee, r.tax, r.total, r.cancel_reason || '']);
      L.downloadCSV(`orders-${new Date().toISOString().slice(0, 10)}.csv`, [head, ...body]);
    };
    host.querySelectorAll('[data-order]').forEach(tr => tr.onclick = () => openOrder(tr.dataset.order));
    host.querySelector('[data-keys]').onclick = () => L.shortcutHelp();
    paint();
    /* one row is always picked, so the arrow keys have somewhere to start */
    function paint() {
      const trs = [...host.querySelectorAll('[data-order]')];
      if (!trs.length) return;
      if (sel > trs.length - 1) sel = trs.length - 1;
      if (sel < 0) sel = 0;
      trs.forEach((tr, i) => tr.classList.toggle('sel', i === sel));
      trs[sel].scrollIntoView({ block: 'nearest' });
    }
    /* a key only does the step that fits the order in front of you */
    const step = async (from, to) => {
      const o = rows[sel];
      if (!o) return;
      if (o.status !== from) return L.toast(tr('الطلب ده مش في الخطوة دي', 'That order is not at this step'), 'info');
      if (!await confirmStatus(o, to)) return;
      await L.api.upd('orders', { id: `eq.${o.id}` }, { status: to });
      L.toast(t('saved')); draw();
    };
    const act = async kind => {
      const o = rows[sel];
      if (!o) return;
      if (kind === 'open') return openOrder(o.id);
      if (kind === 'print') return L.reprintOrder(o, state.rest);
      if (kind === 'accept') return step('new', 'preparing');
      if (kind === 'ready') return step('preparing', 'ready');
      if (kind === 'cancel') {
        if (o.status === 'cancelled') return;
        if (await L.cancelOrderWithReason(o)) { L.toast(t('saved')); draw(); }
      }
    };
    stop();
    unbind = L.bindKeys(e => {
      const k = e.key.toLowerCase();
      if (e.key === 'ArrowDown') { e.preventDefault(); sel++; paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel--; paint(); }
      else if (e.key === 'Enter') { e.preventDefault(); act('open'); }
      else if (k === 'a') { e.preventDefault(); act('accept'); }
      else if (k === 'r') { e.preventDefault(); act('ready'); }
      else if (k === 'c') { e.preventDefault(); act('cancel'); }
      else if (k === 'p') { e.preventDefault(); act('print'); }
      else if (e.key === '?') { e.preventDefault(); L.shortcutHelp(); }
    });
  };
  await draw();
}

/* manual payment methods the owner can switch on in settings */
const PAY_LABELS = { instapay: 'إنستاباي', vodafone_cash: 'فودافون كاش', fawry: 'فوري باي', cash: 'كاش' };
const payLabel = k => PAY_LABELS[k] || k || '';
const payBadge = st => {
  const map = { pending: ['warn', tr('مستني التأكيد', 'Awaiting confirmation')], confirmed: ['ok', tr('متأكد', 'Confirmed')], rejected: ['bad', tr('مرفوض', 'Rejected')], cash: ['', tr('كاش', 'Cash')] };
  const [cls, label] = map[st] || ['', tr('مش محدد', 'Not set')];
  return `<span class="badge ${cls}">${label}</span>`;
};

async function openOrder(id) {
  const o = await L.api.one('orders', { id: `eq.${id}`, select: '*' });
  const items = await L.api.sel('order_items', { order_id: `eq.${id}`, select: '*' });
  /* in the demo the database says whether this order came from this browser;
     a stranger's order is shown but never offers a button */
  const mine = o.mine === undefined ? true : !!o.mine;
  const m = L.modal({
    title: `${t('order_no')} #${o.number}`, wide: true,
    body: `<div class="grid g2" style="gap:16px">
      <div class="stack" style="gap:4px">
        ${fieldRow(t('status'), orderBadge(o.status))}
        ${fieldRow(t('type'), typeLabel(o.type))}
        ${o.table_label ? fieldRow(t('table'), tableChip(o.table_label)) : ''}
        ${fieldRow(t('customer'), esc(o.customer_name || '—'))}
        ${fieldRow(t('phone'), esc(o.customer_phone || '—'))}
        ${o.address ? fieldRow(t('address'), esc(o.address)) : ''}
        ${fieldRow(t('time'), dt(o.created_at) + ' ' + tm(o.created_at))}
        ${o.notes ? fieldRow(t('notes'), esc(o.notes)) : ''}
        ${o.payment_method ? `<div class="field" style="margin-top:8px"><label>${tr('الدفع', 'Payment')}</label>
          <div class="card flat card-pad stack" style="gap:8px">
            <div class="spread"><b>${esc(payLabel(o.payment_method))}</b>${payBadge(o.payment_status)}</div>
            ${o.payment_sender_name || o.payment_sender_phone ? `<div class="small muted">${tr('من', 'From')}: ${esc(o.payment_sender_name || '')}${o.payment_sender_phone ? ' · ' + esc(o.payment_sender_phone) : ''}</div>` : ''}
            ${o.payment_proof ? `<a href="${esc(o.payment_proof)}" target="_blank" rel="noopener"><img src="${esc(o.payment_proof)}" alt="" style="max-width:100%;max-height:220px;border-radius:12px;border:1px solid var(--line)"></a>` : ''}
          </div></div>` : ''}
        ${o.cancel_reason ? `<div class="field" style="margin-top:8px"><label>${t('cancel_reason')}</label>
          <div class="card flat card-pad" style="border-color:var(--bad,#f0c2bd);background:rgba(180,35,24,.06)">${esc(o.cancel_reason)}</div></div>` : ''}
      </div>
      <div>
        <div class="card flat card-pad">
          ${items.map(i => `<div class="line-item"><div class="grow">
            <div class="cell-main">${esc(pick(i, 'name'))} × ${i.qty}</div>
            ${(i.options || []).length ? `<div class="cell-sub">${i.options.map(x => esc(x.name)).join(' · ')}</div>` : ''}
          </div><b class="num">${money(i.line_total, state.cur)}</b></div>`).join('')}
          <div class="spread" style="padding-top:12px"><span class="muted">${t('total')}</span><b class="num" style="font-size:18px">${money(o.total, state.cur)}</b></div>
        </div>
      </div></div>`,
    footer: `<button class="btn" data-close>${t('close')}</button>
      <button class="btn" data-reprint>${ic('printer')} ${tr('طباعة الفاتورة', 'Reprint invoice')}</button>
      ${o.payment_status === 'pending' ? `<button class="btn" data-payok>${ic('check')} ${tr('تأكيد التحويل', 'Confirm transfer')}</button>
      <button class="btn ghost" data-payno>${ic('x')} ${tr('رفض التحويل', 'Reject transfer')}</button>` : ''}
      ${!mine || o.status === 'cancelled' ? '' : `<button class="btn danger" data-cancel>${t('st_cancelled')}</button>`}
      ${mine ? `<button class="btn primary" data-next></button>` : ''}`,
    onClose: () => unbind()
  });
  const next = { new: 'preparing', preparing: 'ready', ready: 'completed', completed: null, cancelled: null }[o.status];
  const nextBtn = m.el.querySelector('[data-next]');
  if (!nextBtn) { /* not this browser's order */ }
  else if (!next) nextBtn.remove(); else nextBtn.innerHTML = ic('check') + ' ' + t('st_' + next);
  const done = () => { m.close(); L.toast(t('saved')); window.dispatchEvent(new HashChangeEvent('hashchange')); };

  if (nextBtn && next) nextBtn.onclick = async () => {
    if (!await confirmStatus(o, next)) return;
    await L.api.upd('orders', { id: `eq.${id}` }, { status: next });
    done();
  };
  m.el.querySelector('[data-close]').onclick = m.close;
  const paySet = async action => {
    const r = await L.api.rpc('order_confirm_payment', { p_order: id, p_action: action });
    if (!r.ok || r.body?.ok === false) return L.toast(r.body?.error || t('error'), 'bad');
    done();
  };
  const payOk = m.el.querySelector('[data-payok]');
  if (payOk) payOk.onclick = () => paySet('confirm');
  const payNo = m.el.querySelector('[data-payno]');
  if (payNo) payNo.onclick = () => paySet('reject');
  const reprint = async () => L.printReceipt(o, items, state.rest);
  m.el.querySelector('[data-reprint]').onclick = reprint;
  /* the same keys as the kitchen, so one hand position works everywhere */
  const unbind = L.bindKeys(async e => {
    const k = e.key.toLowerCase();
    if (k === 'p') { e.preventDefault(); reprint(); }
    else if (k === 'c' && cancelBtn) { e.preventDefault(); cancelBtn.click(); }
    else if ((k === 'a' || e.key === 'Enter') && nextBtn && next) { e.preventDefault(); nextBtn.click(); }
    else if (e.key === '?') { e.preventDefault(); L.shortcutHelp(); }
  });
  const cancelBtn = m.el.querySelector('[data-cancel]');
  if (cancelBtn) cancelBtn.onclick = async () => {
    const reason = await L.askCancelReason(o);
    if (!reason) return;
    await L.api.upd('orders', { id: `eq.${id}` }, { status: 'cancelled', cancel_reason: reason });
    done();
  };
}

/* ----------------------------------------------------------------- tables */
async function tables(host) {
  const rows = await L.api.sel('dining_tables', { restaurant_id: `eq.${state.rid}`, select: '*', order: 'label' });
  const open = await L.api.sel('orders', { restaurant_id: `eq.${state.rid}`, status: 'in.(new,preparing,ready)', select: 'table_id,id,number,total' });
  const busy = new Map((open || []).filter(o => o.table_id).map(o => [o.table_id, o]));
  host.innerHTML = `
    <div class="spread" style="margin-bottom:16px">
      <p class="muted small" style="margin:0">${rows.length} ${t('tables')} · ${busy.size} ${t('st_new')}</p>
      <button class="btn primary sm" data-add>${ic('plus')} ${t('add')}</button>
    </div>
    <div class="grid g4">${rows.map(r => {
      const o = busy.get(r.id);
      const res = r.status === 'reserved' && r.reserved_at ? r : null;
      return `<div class="card card-pad stack" style="gap:8px">
        <div class="spread"><b>${esc(r.label)}</b>${o ? '<span class="badge warn dot">' + t('st_new') + '</span>'
          : res ? '<span class="badge" style="border-color:var(--info);color:var(--info)">' + t('reserved') + '</span>'
          : '<span class="badge ok dot">' + t('available') + '</span>'}</div>
        <div class="cell-sub">${esc(r.zone || '')} · ${r.seats} ${t('seats')}</div>
        ${o ? `<div class="mono small">#${o.number} · ${money(o.total, state.cur)}</div>` : ''}
        ${res ? `<div class="small">${t('reserved_for')} <b>${esc(r.reserved_name || '')}</b> · ${tm(r.reserved_at)} ${dt(r.reserved_at)}</div>
          <div class="mono small">${esc(r.reserved_phone || '')}${r.reserved_party ? ' · ' + r.reserved_party : ''}</div>` : ''}
        <div class="row" style="gap:6px;margin-top:4px">
          <button class="btn sm" data-qr="${r.id}">${ic('qr')}</button>
          <button class="btn sm" data-res="${r.id}">${ic('clock')} ${res ? t('clear_reservation') : t('reserve')}</button>
          <button class="btn sm" data-edit="${r.id}">${ic('edit')}</button>
          <button class="btn sm ghost" data-del="${r.id}">${ic('trash')}</button>
        </div></div>`;
    }).join('') || emptyBox()}</div>`;

  host.querySelector('[data-add]').onclick = () => tableForm();
  host.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => tableForm(rows.find(r => r.id === b.dataset.edit)));
  host.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    if (!await L.confirmDialog()) return;
    await L.api.del('dining_tables', { id: `eq.${b.dataset.del}` });
    L.toast(t('deleted')); window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  host.querySelectorAll('[data-res]').forEach(b => b.onclick = () => reserveForm(rows.find(r => r.id === b.dataset.res)));
  host.querySelectorAll('[data-qr]').forEach(b => b.onclick = async () => {
    const tb = rows.find(r => r.id === b.dataset.qr);
    const url = `${L.publicSiteURL(state.rest.slug)}?t=${tb.qr_token}`;
    const m = L.modal({ title: `${t('qrcodes')} · ${tb.label}`, body: `<div class="stack" style="align-items:center;gap:14px">
      <div class="qr-box" id="qrbox"></div><code class="mono small">${esc(url)}</code>
      <button class="btn sm" data-copy>${ic('copy')} ${t('copy_link')}</button></div>` });
    L.makeQR(m.body.querySelector('#qrbox'), url, 220);
    m.body.querySelector('[data-copy]').onclick = () => L.copyText(url);
  });
}

function reserveForm(row) {
  const on = row.status === 'reserved' && row.reserved_at;
  if (on) {
    L.confirmDialog(`${t('clear_reservation')} · ${row.label}`).then(async ok => {
      if (!ok) return;
      await L.api.upd('dining_tables', { id: `eq.${row.id}` },
        { status: 'free', reserved_name: null, reserved_phone: null, reserved_at: null, reserved_party: null });
      L.toast(t('saved')); window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    return;
  }
  const d = new Date(Date.now() + 3600e3);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const m = L.modal({ title: `${t('reserve')} · ${row.label}`, body: `<div class="stack" style="gap:12px">
    <div class="field"><label>${t('reserved_for')}</label><input id="rv_name"></div>
    <div class="frow" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      <div class="field"><label>${t('phone')}</label><input id="rv_phone" inputmode="tel"></div>
      <div class="field"><label>${t('party')}</label><input id="rv_party" type="number" min="1" value="2"></div>
    </div>
    <div class="field"><label>${t('when')}</label><input id="rv_at" type="datetime-local" value="${local}"></div>
    <div class="row" style="justify-content:flex-end;gap:8px"><button class="btn" data-x>${t('cancel')}</button>
      <button class="btn primary" data-ok>${ic('check')} ${t('save')}</button></div></div>` });
  m.body.querySelector('[data-ok]').onclick = async () => {
    const name = m.body.querySelector('#rv_name').value.trim();
    const phone = m.body.querySelector('#rv_phone').value.trim();
    const at = m.body.querySelector('#rv_at').value;
    if (!name || !phone || !at) { L.toast(t('fill_all'), 'bad'); return; }
    await L.api.upd('dining_tables', { id: `eq.${row.id}` }, {
      status: 'reserved', reserved_name: name, reserved_phone: phone,
      reserved_party: Number(m.body.querySelector('#rv_party').value) || null,
      reserved_at: new Date(at).toISOString()
    });
    m.close(); L.toast(t('saved')); window.dispatchEvent(new HashChangeEvent('hashchange'));
  };
}

function tableForm(row) {
  const fields = [
    { name: 'label', label: t('table'), placeholder: 'ترابيزة ١' },
    { name: 'seats', label: t('seats'), type: 'number', min: 1 },
    { name: 'zone', label: 'المنطقة', placeholder: 'الصالة' }
  ];
  const m = L.modal({
    title: row ? t('edit') : t('add'), body: `<div class="f2">${L.buildForm(fields, row || { seats: 2 })}</div>`,
    footer: `<button class="btn" data-x2>${t('cancel')}</button><button class="btn primary" data-save>${t('save')}</button>`
  });
  m.el.querySelector('[data-x2]').onclick = m.close;
  m.el.querySelector('[data-save]').onclick = async () => {
    const v = L.readForm(m.body, fields);
    v.restaurant_id = state.rid;
    if (row) await L.api.upd('dining_tables', { id: `eq.${row.id}` }, v);
    else await L.api.ins('dining_tables', v);
    m.close(); L.toast(t('saved')); window.dispatchEvent(new HashChangeEvent('hashchange'));
  };
}

/* ------------------------------------------------------------------- menu */
async function menuView(host) {
  const [cats, prods, groups] = await Promise.all([
    L.api.sel('categories', { restaurant_id: `eq.${state.rid}`, select: '*', order: 'sort_order' }),
    L.api.sel('products', { restaurant_id: `eq.${state.rid}`, select: '*', order: 'sort_order' }),
    L.api.sel('option_groups', { restaurant_id: `eq.${state.rid}`, select: '*' })
  ]);
  const byCat = c => prods.filter(p => p.category_id === c.id);
  host.innerHTML = `
    <div class="spread" style="margin-bottom:16px">
      <div class="row" style="gap:8px">
        <span class="badge">${prods.length} ${t('menu')}</span>
        <span class="badge">${cats.length} ${t('category')}</span>
      </div>
      <div class="row" style="gap:8px">
        <button class="btn sm" data-addcat>${ic('layers')} ${t('category')}</button>
        <button class="btn primary sm" data-addprod>${ic('plus')} ${t('add')}</button>
      </div>
    </div>
    ${cats.length ? cats.map(c => `
      <section class="card" style="margin-bottom:18px">
        <div class="card-head">
          <span class="avatar">${esc(c.icon || '·')}</span>
          <h3>${esc(pick(c, 'name'))}<span class="cell-sub" style="margin-inline-start:8px">${byCat(c).length}</span></h3>
          <button class="btn sm ghost" data-editcat="${c.id}">${ic('edit')}</button>
          <button class="btn sm ghost" data-delcat="${c.id}">${ic('trash')}</button>
        </div>
        <div class="card-pad">
          ${byCat(c).length ? `<div class="menu-grid">${byCat(c).map(p => dishCard(p)).join('')}</div>` : emptyBox(t('empty_title'), t('empty_body'))}
        </div>
      </section>`).join('') : emptyBox(t('empty_title'), 'أضف أول قسم في المنيو', `<button class="btn primary" data-addcat>${ic('plus')} ${t('category')}</button>`)}
    ${prods.filter(p => !p.category_id).length ? card('بدون قسم', `<div class="card-pad"><div class="menu-grid">${prods.filter(p => !p.category_id).map(dishCard).join('')}</div></div>`) : ''}`;

  host.querySelectorAll('[data-addcat]').forEach(b => b.onclick = () => catForm());
  host.querySelectorAll('[data-editcat]').forEach(b => b.onclick = () => catForm(cats.find(c => c.id === b.dataset.editcat)));
  host.querySelectorAll('[data-delcat]').forEach(b => b.onclick = async () => {
    if (!await L.confirmDialog()) return;
    await L.api.del('categories', { id: `eq.${b.dataset.delcat}` });
    L.toast(t('deleted')); window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  host.querySelector('[data-addprod]') && (host.querySelector('[data-addprod]').onclick = () => prodForm(null, cats));
  host.querySelectorAll('[data-prod]').forEach(b => b.onclick = () => prodForm(prods.find(p => p.id === b.dataset.prod), cats));
  host.querySelectorAll('[data-delprod]').forEach(b => b.onclick = async e => {
    e.stopPropagation();
    if (!await L.confirmDialog()) return;
    await L.api.del('products', { id: `eq.${b.dataset.delprod}` });
    L.toast(t('deleted')); window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  host.querySelectorAll('[data-toggle]').forEach(b => b.onclick = async e => {
    e.stopPropagation();
    const p = prods.find(x => x.id === b.dataset.toggle);
    await L.api.upd('products', { id: `eq.${p.id}` }, { is_available: !p.is_available });
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

function dishCard(p) {
  const img = (p.images || [])[0];
  return `<div class="card dish" data-prod="${p.id}">
    <div class="tile">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<div class="ph">${ic('book')}</div>`}</div>
    <div class="body">
      <div class="spread" style="align-items:flex-start">
        <b style="font-size:14px">${esc(pick(p, 'name'))}</b>
        ${p.is_available ? '' : `<span class="badge bad">${t('inactive')}</span>`}
      </div>
      <div class="cell-sub truncate">${esc(pick(p, 'description') || '')}</div>
      <div class="row" style="gap:4px">${(p.labels || []).map(l => `<span class="badge accent tiny">${esc(l)}</span>`).join('')}</div>
      <div class="price-row">
        <b class="price">${money(p.compare_price || p.price, state.cur)}</b>
        ${p.compare_price ? `<span class="was">${money(p.price, state.cur)}</span>` : ''}
        <span class="grow"></span>
        <button class="btn sm ghost" data-toggle="${p.id}" title="availability">${ic(p.is_available ? 'eye' : 'x')}</button>
        <button class="btn sm ghost" data-delprod="${p.id}">${ic('trash')}</button>
      </div>
    </div></div>`;
}

function catForm(row) {
  const fields = [
    { name: 'name_ar', label: t('name_ar') }, { name: 'name_en', label: t('name_en') },
    { name: 'icon', label: 'أيقونة (إيموجي)', placeholder: '🍖' },
    { name: 'sort_order', label: t('sort'), type: 'number' },
    { name: 'description_ar', label: t('description'), type: 'textarea', full: true },
    { name: 'is_active', label: t('active'), type: 'switch' }
  ];
  const m = L.modal({
    title: row ? t('edit') : t('add'), body: `<div class="f2">${L.buildForm(fields, row || { is_active: true, sort_order: 0 })}</div>`,
    footer: `<button class="btn" data-x2>${t('cancel')}</button><button class="btn primary" data-save>${t('save')}</button>`
  });
  m.el.querySelector('[data-x2]').onclick = m.close;
  m.el.querySelector('[data-save]').onclick = async () => {
    const btn = m.el.querySelector('[data-save]');
    const v = L.readForm(m.body, fields); v.restaurant_id = state.rid;
    v.sort_order = Number(v.sort_order) || 0;
    if (!v.name_ar && !v.name_en) { L.toast(L.tr('اكتب اسم القسم', 'Enter a section name'), 'bad'); return; }
    btn.disabled = true;
    try {
      if (row) await L.api.upd('categories', { id: `eq.${row.id}` }, v); else await L.api.ins('categories', v);
      m.close(); L.toast(t('saved')); window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (e) {
      btn.disabled = false;
      L.toast(writeError(e), 'bad');
    }
  };
}

function prodForm(row, cats, preset = {}) {
  const vals = {
    ...(row || {}), ...preset,
    photos: row ? (row.images || []) : (preset.photos || []),
    category_id: (row && row.category_id) || preset.category_id || (cats[0] && cats[0].id) || '',
    is_available: row ? row.is_available : true,
    is_featured: row ? !!row.is_featured : false
  };
  const main = [
    { name: 'photos', label: L.tr('صور الصنف', 'Dish photos'), type: 'photos', full: true,
      placeholder: L.tr('أضف صور', 'Add photos'),
      hint: L.tr('أول صورة هي الرئيسية. تقدر تختار أكتر من صورة مرة واحدة.', 'The first photo is the main one. You can pick several at once.') },
    { name: 'name_ar', label: L.tr('اسم الصنف', 'Dish name') },
    { name: 'price', label: L.tr('السعر', 'Price'), type: 'number', step: '0.01' },
    { name: 'category_id', label: L.tr('القسم', 'Category'), type: 'select', full: true,
      options: cats.map(c => ({ value: c.id, label: pick(c, 'name') })) }
  ];
  const more = [
    { name: 'name_en', label: L.tr('الاسم بالإنجليزي', 'English name') },
    { name: 'compare_price', label: L.tr('السعر قبل الخصم', 'Was price'), type: 'number', step: '0.01' },
    { name: 'description_ar', label: L.tr('الوصف', 'Description'), type: 'textarea', full: true },
    { name: 'calories', label: L.tr('سعرات', 'Calories'), type: 'number' },
    { name: 'prep_minutes', label: L.tr('وقت التحضير (دقيقة)', 'Prep (min)'), type: 'number' },
    { name: 'sort_order', label: L.tr('الترتيب', 'Order'), type: 'number' },
    { name: 'is_available', label: L.tr('متاح', 'Available'), type: 'switch' },
    { name: 'is_featured', label: L.tr('مميز', 'Featured'), type: 'switch' }
  ];
  const fields = [...main, ...more];
  const m = L.modal({
    title: row ? L.tr('تعديل الصنف', 'Edit dish') : L.tr('صنف جديد', 'New dish'),
    wide: true, sheet: true,
    body: `<div class="f2">${L.buildForm(main, vals)}</div>
      <details class="more" open><summary>${L.tr('إضافات بسعر (اختياري)', 'Priced add-ons (optional)')}</summary>
        <div class="addons" data-addons></div>
        <button type="button" class="btn sm" data-addgroup>${ic('plus')} ${L.tr('مجموعة إضافات', 'Add-on group')}</button>
      </details>
      <details class="more"><summary>${L.tr('تفاصيل إضافية (اختياري)', 'More details (optional)')}</summary>
        <div class="f2">${L.buildForm(more, vals)}</div></details>`,
    footer: `<button class="btn" data-x2>${t('cancel')}</button>
      ${row ? '' : `<button class="btn" data-save-new>${L.tr('حفظ وأضف تاني', 'Save + add another')}</button>`}
      <button class="btn primary" data-save>${t('save')}</button>`
  });
  L.wirePhotoFields(m.body);

  /* ---- priced add-ons (option groups scoped to this product) ---- */
  const addonHost = m.body.querySelector('[data-addons]');
  let addonTouched = false; /* typing before the saved add-ons arrive must not be wiped */
  addonHost.addEventListener('input', () => { addonTouched = true; });
  const readAddons = () => [...addonHost.querySelectorAll('.addon-group')].map(g => ({
    name: (g.querySelector('.addon-name').value || '').trim(),
    items: [...g.querySelectorAll('.addon-item')].map(it => ({
      name: (it.querySelector('.ai-name').value || '').trim(),
      price: Number(it.querySelector('.ai-price').value) || 0
    })).filter(i => i.name)
  })).filter(g => g.name || g.items.length);
  const drawAddons = list => {
    addonHost.innerHTML = (list || []).map((g, gi) => `
      <div class="addon-group">
        <div class="addon-head">
          <input class="addon-name" value="${esc(g.name || '')}" placeholder="${L.tr('اسم المجموعة، مثال: إضافات', 'Group name, e.g. Extras')}">
          <button type="button" class="btn sm ghost" data-delg="${gi}">${ic('trash')}</button>
        </div>
        ${(g.items || []).map(it => `
          <div class="addon-item">
            <input class="ai-name" value="${esc(it.name || '')}" placeholder="${L.tr('اسم الإضافة', 'Add-on name')}">
            <input class="ai-price" type="number" step="0.01" min="0" value="${it.price || 0}" inputmode="decimal">
            <button type="button" class="btn sm ghost" data-deli>${ic('x')}</button>
          </div>`).join('')}
        <button type="button" class="btn sm ghost" data-addi>${ic('plus')} ${L.tr('اختيار بسعر', 'Option with price')}</button>
      </div>`).join('') || `<p class="hint" style="margin:0 0 8px">${L.tr('مفيش إضافات على الصنف ده.', 'No add-ons on this dish yet.')}</p>`;
  };
  addonHost.addEventListener('click', e => {
    addonTouched = true;
    const list = readAddons();
    const g = e.target.closest('[data-delg]');
    const ai = e.target.closest('[data-addi]');
    const di = e.target.closest('[data-deli]');
    if (g) { list.splice(Number(g.dataset.delg), 1); drawAddons(list); }
    else if (ai) {
      const gi = [...addonHost.querySelectorAll('.addon-group')].indexOf(ai.closest('.addon-group'));
      list[gi].items.push({ name: '', price: 0 }); drawAddons(list);
    } else if (di) {
      const grp = di.closest('.addon-group');
      const gi = [...addonHost.querySelectorAll('.addon-group')].indexOf(grp);
      const ii = [...grp.querySelectorAll('.addon-item')].indexOf(di.closest('.addon-item'));
      list[gi].items.splice(ii, 1); drawAddons(list);
    }
  });
  m.body.querySelector('[data-addgroup]').onclick = () => {
    const list = readAddons(); list.push({ name: '', items: [{ name: '', price: 0 }] }); drawAddons(list);
  };
  drawAddons([]);
  if (row) {
    (async () => {
      try {
        const gs = await L.api.sel('option_groups', { product_id: `eq.${row.id}`, select: '*', order: 'sort_order' });
        const its = gs.length ? await L.api.sel('option_items', { group_id: `in.(${gs.map(g => g.id).join(',')})`, select: '*', order: 'sort_order' }) : [];
        if (!addonTouched) drawAddons(gs.map(g => ({
          name: g.name_ar,
          items: its.filter(i => i.group_id === g.id).map(i => ({ name: i.name_ar, price: i.price_delta }))
        })));
      } catch (e) { /* keep the empty state */ }
    })();
  }
  const syncAddons = async (pid, list) => {
    const old = await L.api.sel('option_groups', { product_id: `eq.${pid}`, select: 'id' });
    if (old.length) {
      await L.api.del('option_items', { group_id: `in.(${old.map(o => o.id).join(',')})` });
      await L.api.del('option_groups', { product_id: `eq.${pid}` });
    }
    for (let i = 0; i < list.length; i++) {
      const g = list[i];
      const [gr] = await L.api.ins('option_groups', {
        restaurant_id: state.rid, product_id: pid, name_ar: g.name || L.tr('إضافات', 'Extras'),
        name_en: g.name || null, kind: 'single', is_required: false, min_select: 0, max_select: 1, sort_order: i
      });
      if (g.items.length) await L.api.ins('option_items', g.items.map((it, j) => ({
        restaurant_id: state.rid, group_id: gr.id, name_ar: it.name, price_delta: Number(it.price) || 0, is_available: true, sort_order: j
      })));
    }
  };
  m.el.querySelector('[data-x2]').onclick = m.close;
  const save = async again => {
    const v = L.readForm(m.body, fields);
    const imgs = Array.isArray(v.photos) ? v.photos : [];
    delete v.photos;
    v.images = imgs;
    v.restaurant_id = state.rid;
    v.price = Number(v.price) || 0;
    v.sort_order = Number(v.sort_order) || 0;
    if (!v.name_ar && !v.name_en) { L.toast(L.tr('اكتب اسم الصنف', 'Enter a dish name'), 'bad'); return; }
    const btn = m.el.querySelector('[data-save]');
    btn.disabled = true;
    try {
      let pid = row && row.id;
      if (row) await L.api.upd('products', { id: `eq.${row.id}` }, v);
      else { const ins = await L.api.ins('products', v); pid = ins && ins[0] && ins[0].id; }
      await syncAddons(pid, readAddons());
      L.toast(t('saved'));
      m.close();
      if (again) prodForm(null, cats, { category_id: v.category_id });
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (e) { L.toast(writeError(e), 'bad'); btn.disabled = false; }
  };
  m.el.querySelector('[data-save]').onclick = () => save(false);
  const sn = m.el.querySelector('[data-save-new]');
  if (sn) sn.onclick = () => save(true);
}

/* ---------------------------------------------------------------- export */
export const VIEWS = {
  overview: { group: 'manage', render: overview },
  orders: { group: 'manage', render: orders },
  tables: { group: 'manage', render: tables },
  menu: { group: 'manage', render: menuView },
  ...moreViews({ state, card, kpi, emptyBox, fieldRow, analytics, ordersTable, orderBadge, typeLabel, dishCard, STATUS_BADGE })
};
