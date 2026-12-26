/* Sahlahaly Menu — demo mode.
   ?demo=1 (or /menu/demo) opens the dashboard on the public demo restaurant.

   Orders, notifications and the menu itself are read from the real demo tenant, so
   an order placed on the customer menu shows up here on its own. The database lets
   an anonymous visitor read and drive DEMO restaurants only (menu.is_demo_restaurant):
   an order's status and cancel reason, and marking a notification read. Everything
   else is echoed locally and never leaves the page. */
import { TABLES, RPCS } from './demo-data.js?v=2';

export const isDemo = () => /(^|[?&])demo=1(&|$)/.test(location.search) || /\/menu\/demo\/?$/.test(location.pathname);

export const DEMO_SESSION = {
  access_token: 'demo-session', refresh_token: null, expires_at: 4102444800,
  token_type: 'bearer', demo: true,
  user: { id: 'demo-owner', email: 'demo@sahlahaly.com', user_metadata: { name: 'مطعم النخلة' } }
};

/* the demo restaurant row in the menu schema (is_demo = true) */
export const DEMO_RID = '32d7eb96-f184-4e2d-be7f-28ad258dcccf';

const API = 'https://jnyyjbezwmmliosktxsa.supabase.co';
const KEY = 'sb_publishable_CmWy0qDoU250H_OjFwJJjw_uMQDqF6J';
const SCHEMA = 'menu';

/* real tables a visitor may read for the demo tenant */
const LIVE = new Set(['restaurants', 'products', 'categories', 'option_groups', 'option_items',
  'dining_tables', 'offers', 'reviews', 'loyalty_settings', 'orders', 'order_items', 'notifications']);

/* the only two tables the sandbox policy lets a visitor write */
const LIVE_WRITE = new Set(['orders', 'notifications']);

/* what the owner tries in the demo stays on his own device */
const SETTINGS_KEY = 'shm:demo:settings';

const SKIP = ['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'];
const clone = v => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

function filter(rows, q) {
  let out = rows;
  for (const [k, v] of q.entries()) {
    if (SKIP.includes(k) || typeof v !== 'string') continue;
    if (v.startsWith('eq.')) { const t = v.slice(3); out = out.filter(r => String(r[k]) === t); }
    else if (v.startsWith('in.(')) {
      const set = v.slice(4, -1).split(',').map(s => s.trim().replace(/^"|"$/g, ''));
      out = out.filter(r => set.includes(String(r[k])));
    } else if (v.startsWith('is.')) {
      const t = v.slice(3); out = out.filter(r => (t === 'null' ? r[k] == null : String(r[k]) === t));
    }
  }
  const order = q.get('order');
  if (order) {
    const [col, dir] = order.split('.');
    out = out.slice().sort((a, b) => {
      const x = a[col], y = b[col];
      if (x === y) return 0;
      return (x > y ? 1 : -1) * (dir === 'desc' ? -1 : 1);
    });
  }
  const limit = Number(q.get('limit'));
  if (limit > 0) out = out.slice(0, limit);
  return clone(out);
}

let seq = 1000;
function write(table, method, q, body) {
  const rows = TABLES[table] || (TABLES[table] = []);
  const rowsIn = Array.isArray(body) ? body : [body];
  if (method === 'POST') {
    const added = rowsIn.map(r => Object.assign({ id: r.id || table + '-new-' + (++seq), created_at: r.created_at || new Date().toISOString() }, r));
    rows.push(...added);
    return clone(added);
  }
  const hit = filter(rows, q);
  const ids = new Set(hit.map(r => r.id));
  if (method === 'PATCH') {
    const patch = rowsIn[0] || {};
    const out = [];
    rows.forEach(r => { if (ids.has(r.id)) { Object.assign(r, patch); out.push(r); } });
    return clone(out);
  }
  if (method === 'DELETE') {
    for (let i = rows.length - 1; i >= 0; i--) if (ids.has(rows[i].id)) rows.splice(i, 1);
    return clone(hit);
  }
  return [];
}

/* ------------------------------------------------------------ real tenant */
function demoHeaders(method, hasBody) {
  const h = { apikey: KEY, 'Accept-Profile': SCHEMA, 'Content-Profile': SCHEMA };
  if (hasBody) h['Content-Type'] = 'application/json';
  if (method !== 'GET') h.Prefer = 'return=representation';
  return h;
}

async function liveCall(path, method = 'GET', body) {
  const res = await fetch(API + path, {
    method, headers: demoHeaders(method, body !== undefined),
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const err = new Error((data && (data.message || data.error)) || 'demo_request_failed');
    err.status = res.status; err.body = data;
    throw err;
  }
  return data;
}

/* the owner's own settings experiments, overlaid on the real row */
function savedSettings() {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null'); } catch { return null; }
}
function withSettings(row) {
  const saved = savedSettings();
  if (!row || !saved) return row;
  const out = Object.assign({}, row, saved);
  if (saved.settings) out.settings = Object.assign({}, row.settings || {}, saved.settings);
  delete out.id;
  return Object.assign({}, row, out);
}
function keepSettings(patch) {
  if (!patch) return;
  const keep = {};
  for (const k of ['settings', 'menu_theme', 'theme', 'primary_color', 'accent_color', 'name_ar', 'tagline_ar']) {
    if (patch[k] !== undefined) keep[k] = patch[k];
  }
  if (!Object.keys(keep).length) return;
  try {
    const prev = savedSettings() || {};
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(Object.assign({}, prev, keep)));
  } catch {}
}

/* the token the browser that placed an order keeps; only it may move that order */
const TOKEN_KEY = 'shm:demo:token';
function demoToken() { try { return localStorage.getItem(TOKEN_KEY) || null; } catch { return null; } }
export function rememberOrderToken(t) { try { if (t) localStorage.setItem(TOKEN_KEY, t); } catch {} }

/* nothing personal comes back from the database: names arrive as a first name and
   phones masked, so a demo order can never hand another visitor someone's mobile */
const withRest = rows => (Array.isArray(rows) ? rows.map(r => Object.assign({ restaurant_id: DEMO_RID }, r)) : rows);

async function liveRead(table, qs) {
  const q = new URLSearchParams(qs || '');
  if (table === 'orders') return filter(withRest(await liveCall('/rest/v1/rpc/demo_orders', 'POST', { p_token: demoToken() })), q);
  if (table === 'order_items') return filter(await liveCall('/rest/v1/rpc/demo_order_items', 'POST', {}), q);
  if (table === 'notifications') return filter(withRest(await liveCall('/rest/v1/rpc/demo_notifications', 'POST', {})), q);
  const rows = await liveCall(`/rest/v1/${table}${qs ? '?' + qs : ''}`);
  if (table === 'restaurants' && Array.isArray(rows)) return rows.map(withSettings);
  const merged = overlayApply(table, rows);
  return merged === rows ? rows : filter(merged, q);
}

async function liveWrite(table, method, qs, body) {
  const q = new URLSearchParams(qs || '');
  if (table === 'orders' && method === 'PATCH') {
    const id = String(q.get('id') || '').replace(/^eq\./, '');
    const patch = Array.isArray(body) ? body[0] : body || {};
    const r = await liveCall('/rest/v1/rpc/demo_order_status', 'POST', {
      p_order: id, p_token: demoToken(), p_status: patch.status, p_reason: patch.cancel_reason || null
    });
    if (r && r.ok === false) {
      const why = r.error === 'not_yours'
        ? 'الطلب ده مش من الجهاز ده — العرض التجريبي بيسمح بتغيير حالة طلباتك انت بس.'
        : r.error === 'reason_required' ? 'اكتب سبب الإلغاء الأول.' : 'مقدرتش أعدّل الطلب.';
      const err = new Error(why); err.body = r; throw err;
    }
    return [{ id, status: patch.status, cancel_reason: patch.cancel_reason || null }];
  }
  if (table === 'notifications' && method === 'PATCH') {
    await liveCall('/rest/v1/rpc/demo_notifications_read', 'POST', {});
    return [];
  }
  return liveCall(`/rest/v1/${table}${qs ? '?' + qs : ''}`, method, body);
}

/* Menu tables the owner edits in the demo. A demo visitor may not write these to
   the database, so the edit is kept on this device and laid over the real tenant:
   the screen answers like the real product, and nothing leaves the browser. */
const OVERLAY = new Set(['categories', 'products', 'option_groups', 'option_items',
  'dining_tables', 'qr_codes', 'offers', 'rewards', 'stamp_campaigns', 'levels']);
const LOCAL_KEY = 'shm:demo:local';

function overlayAll() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}') || {}; } catch { return {}; }
}
function overlayFor(table) {
  const o = overlayAll()[table] || {};
  return {
    added: Array.isArray(o.added) ? o.added : [],
    patched: o.patched && typeof o.patched === 'object' ? o.patched : {},
    deleted: Array.isArray(o.deleted) ? o.deleted : []
  };
}
function overlaySave(table, o) {
  try { const all = overlayAll(); all[table] = o; localStorage.setItem(LOCAL_KEY, JSON.stringify(all)); } catch {}
}

/* the real rows with this device's demo edits on top */
function overlayApply(table, rows) {
  if (!OVERLAY.has(table) || !Array.isArray(rows)) return rows;
  const o = overlayFor(table);
  if (!o.added.length && !o.deleted.length && !Object.keys(o.patched).length) return rows;
  const out = rows
    .filter(r => !o.deleted.includes(String(r.id)))
    .map(r => (o.patched[String(r.id)] ? Object.assign({}, r, o.patched[String(r.id)]) : r));
  for (const a of o.added) {
    if (o.deleted.includes(String(a.id))) continue;
    const patch = o.patched[String(a.id)];
    out.push(patch ? Object.assign({}, a, patch) : a);
  }
  return out;
}

function localWrite(table, method, q, body) {
  const o = overlayFor(table);
  const rowsIn = Array.isArray(body) ? body : [body];
  const id = String(q.get('id') || '').replace(/^eq\./, '');
  if (method === 'POST') {
    const added = rowsIn.map(r => Object.assign(
      { id: r.id || 'demo-' + table + '-' + (++seq), created_at: r.created_at || new Date().toISOString() }, r));
    o.added.push(...added);
    overlaySave(table, o);
    return clone(added);
  }
  if (!id) return write(table, method, q, body);
  if (method === 'PATCH') {
    const patch = rowsIn[0] || {};
    o.patched[id] = Object.assign({}, o.patched[id] || {}, patch);
    overlaySave(table, o);
    const base = o.added.find(r => String(r.id) === id);
    return [Object.assign({}, base || { id }, o.patched[id])];
  }
  if (method === 'DELETE') {
    const at = o.added.findIndex(r => String(r.id) === id);
    if (at >= 0) o.added.splice(at, 1);
    else if (!o.deleted.includes(id)) o.deleted.push(id);
    delete o.patched[id];
    overlaySave(table, o);
    return [{ id }];
  }
  return write(table, method, q, body);
}

/* writes the sandbox is not allowed to make: echo them so the screen still
   answers, and say plainly that nothing was saved */
function echoWrite(table, method, q, body) {
  if (table === 'restaurants') {
    const patch = Array.isArray(body) ? body[0] : body;
    keepSettings(patch);
    const id = String(q.get('id') || '').replace(/^eq\./, '') || DEMO_RID;
    return [Object.assign({ id }, patch)];
  }
  if (OVERLAY.has(table)) return localWrite(table, method, q, body);
  return write(table, method, q, body);
}

/* a write the sandbox really saves (order status, notification read) */
export function isLiveWrite(path) {
  const p = String(path).split('?')[0];
  if (p.startsWith('/rest/v1/rpc/')) return false;
  return LIVE_WRITE.has(p.replace(/^\/rest\/v1\//, '').replace(/^\//, ''));
}

export function handle(path, method = 'GET', body) {
  const [p, qs] = String(path).split('?');
  const q = new URLSearchParams(qs || '');
  if (p.startsWith('/rest/v1/rpc/')) {
    const fn = p.slice('/rest/v1/rpc/'.length);
    const v = RPCS[fn];
    return clone(typeof v === 'function' ? v(body) : v === undefined ? null : v);
  }
  const table = p.replace(/^\/rest\/v1\//, '').replace(/^\//, '');

  if (LIVE.has(table)) {
    if (method === 'GET') return liveRead(table, qs);
    if (LIVE_WRITE.has(table)) return liveWrite(table, method, qs, body);
    return echoWrite(table, method, q, body);
  }

  if (!TABLES[table] && method !== 'GET') return [];
  const rows = TABLES[table] || [];
  if (method === 'GET') return filter(rows, q);
  return write(table, method, q, body);
}
