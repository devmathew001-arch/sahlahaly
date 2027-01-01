/* The customer comes back here from the provider's hosted checkout page.
   Nothing about money is decided here: the booking already exists, and this
   page only records that the payment went out so the business can confirm it. */

const API = 'https://jnyyjbezwmmliosktxsa.supabase.co/rest/v1/rpc';
const KEY = 'sb_publishable_CmWy0qDoU250H_OjFwJJjw_uMQDqF6J';

const $ = (id) => document.getElementById(id);
const qs = new URLSearchParams(location.search);

let saved = null;
try { saved = JSON.parse(localStorage.getItem('bk_card') || 'null'); } catch (e) { saved = null; }

const slug = qs.get('b') || (saved && saved.slug) || '';
const ref = qs.get('ref') || (saved && saved.ref) || '';
const token = qs.get('t') || (saved && saved.t) || '';

const CUR_AR = { EGP: 'ج.م', SAR: 'ر.س', AED: 'د.إ', USD: 'دولار', KWD: 'د.ك', QAR: 'ر.ق' };
const money = (n, cur) => new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 }).format(Number(n || 0)) + ' ' + (CUR_AR[cur] || cur || 'ج.م');

async function call(fn, body) {
  const r = await fetch(`${API}/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json', 'Content-Profile': 'public', Accept: 'application/json' },
    body: JSON.stringify(body || {})
  });
  if (!r.ok) throw new Error('net ' + r.status);
  return r.json();
}

function rows(list) {
  $('ret-rows').innerHTML = list.filter(Boolean).map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  $('ret-panel').hidden = false;
}

function done(title, sub) {
  $('ret-title').textContent = title;
  $('ret-sub').textContent = sub;
}

async function boot() {
  if (!ref || !slug) {
    done('مفيش حجز مرتبط بالصفحة دي', 'افتح لينك الحجز من البيزنس، أو ادخل على حجوزاتي بكود الحجز والموبايل.');
    return;
  }
  $('ret-mine').href = `../?b=${encodeURIComponent(slug)}`;
  try {
    const res = await call('api_booking_card_return', { p_slug: slug, p_reference: ref, p_token: token || null });
    if (!res || !res.ok) {
      if (res && res.error === 'no_attempt') {
        done('مفيش عملية دفع بالكارد على الحجز ده', 'لو كنت دفعت فعلًا، اكتب كود الحجز ' + ref + ' وكلّم البيزنس.');
      } else {
        done('مش لاقيين الحجز ده', 'اتأكد من كود الحجز، أو كلّم البيزنس.');
      }
      return;
    }
    done('تم استلام رجوعك من صفحة الدفع', 'الحجز محفوظ. البيزنس هيأكد الدفع بعد ما يظهر عنده.');
    rows([
      ['الحجز', res.reference],
      ['طريقة الدفع', res.provider === 'kashier' ? 'كاشير' : res.provider === 'paymob' ? 'بايموب' : 'كارد'],
      res.amount ? ['المبلغ', money(res.amount, 'EGP')] : null,
      ['حالة الحجز', res.status === 'confirmed' ? 'مؤكد' : res.status === 'pending' ? 'مستني تأكيد البيزنس' : res.status],
    ]);
    $('ret-note').textContent = 'الدفع اتسجل ومستني تأكيد المزوّد. لو الدفع مامشيش، الحجز هيتلغي تلقائيًا ومكانك هيفضى.';
    try { localStorage.removeItem('bk_card'); } catch (e) {}
  } catch (e) {
    done('مش عارفين نوصل للبيانات دلوقتي', 'لو الدفع نجح، البيزنس هيشوفه. اكتب كود الحجز ' + ref + ' وكلّمه.');
  }
}

boot();
