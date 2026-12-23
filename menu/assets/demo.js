/* Sahlahaly Menu — demo mode.
   ?demo=1 (or /menu/demo) serves the dashboard from local sample data.
   No request leaves the page, so a demo visitor can never read or change a real venue. */
import { TABLES, RPCS, RID } from './demo-data.js?v=2';

export const isDemo = () => /(^|[?&])demo=1(&|$)/.test(location.search) || /\/menu\/demo\/?$/.test(location.pathname);

export const DEMO_SESSION = {
  access_token: 'demo-session', refresh_token: null, expires_at: 4102444800,
  token_type: 'bearer', demo: true,
  user: { id: 'demo-owner', email: 'demo@sahlahaly.com', user_metadata: { name: 'مطعم النخلة' } }
};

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

export function handle(path, method = 'GET', body) {
  const [p, qs] = String(path).split('?');
  const q = new URLSearchParams(qs || '');
  if (p.startsWith('/rest/v1/rpc/')) {
    const fn = p.slice('/rest/v1/rpc/'.length);
    const v = RPCS[fn];
    return clone(typeof v === 'function' ? v(body) : v === undefined ? null : v);
  }
  const table = p.replace(/^\/rest\/v1\//, '').replace(/^\//, '');
  if (!TABLES[table] && method !== 'GET') return [];
  const rows = TABLES[table] || [];
  if (method === 'GET') return filter(rows, q);
  return write(table, method, q, body);
}

export const DEMO_RID = RID;
