/* The rebuild's shell, rendered with sample data so the design can be judged
   before the data wiring lands. The account is empty on purpose, so nothing
   here reads the database yet. */

const DAY_START = 9, DAY_END = 21, HOUR = 76;

const staff = [
  { id: 's1', name: 'سارة', color: '#6ef0d0' },
  { id: 's2', name: 'منى', color: '#9fb8ff' },
  { id: 's3', name: 'أحمد', color: '#f4c26b' },
];

const bookings = [
  { id: 1, staff: 's1', from: '10:00', to: '11:30', client: 'نهى محمد', phone: '01012345678', service: 'صبغة شعر', price: 450, paid: 100, status: 'confirmed', source: 'حجز أونلاين', note: 'بتفضل درجة اللون الفاتح، وممنوع الأمونيا.' },
  { id: 2, staff: 's1', from: '12:00', to: '12:45', client: 'عمرو حسن', phone: '01198765432', service: 'قص وتصفيف', price: 180, paid: 0, status: 'pending', source: 'حجز أونلاين', note: '' },
  { id: 3, staff: 's1', from: '14:00', to: '15:00', client: 'سلمى فؤاد', phone: '01234567890', service: 'تنظيف وتقشير البشرة', price: 250, paid: 250, status: 'paid', source: 'حجز أونلاين', note: 'بشرة حساسة، من غير تقشير قوي.' },
  { id: 4, staff: 's1', from: '16:30', to: '17:15', client: 'يوسف علي', phone: '01055512345', service: 'قص وتصفيف', price: 180, paid: 60, status: 'arrived', source: 'حجز أونلاين', note: '' },
  { id: 5, staff: 's2', from: '09:30', to: '10:00', client: 'كريم سمير', phone: '01144455566', service: 'حلاقة الدقن', price: 80, paid: 80, status: 'paid', source: 'جاي من غير ميعاد', note: '' },
  { id: 6, staff: 's2', from: '11:00', to: '12:00', client: 'هبة عادل', phone: '01277788899', service: 'صبغة شعر', price: 600, paid: 200, status: 'confirmed', source: 'حجز أونلاين', note: 'عايزة تفتيح درجتين.' },
  { id: 7, staff: 's2', from: '13:30', to: '14:00', client: 'طارق منير', phone: '01066677788', service: 'حلاقة الدقن', price: 80, paid: 0, status: 'noshow', source: 'حجز أونلاين', note: '' },
  { id: 8, staff: 's2', from: '15:00', to: '16:00', client: 'دينا رامي', phone: '01299900011', service: 'تنظيف وتقشير البشرة', price: 250, paid: 100, status: 'confirmed', source: 'حجز أونلاين', note: '' },
  { id: 9, staff: 's3', from: '10:30', to: '11:15', client: 'محمود سيد', phone: '01011122233', service: 'قص وتصفيف', price: 180, paid: 0, status: 'pending', source: 'جاي من غير ميعاد', note: '' },
  { id: 10, staff: 's3', from: '12:30', to: '13:30', client: 'ريهام فتحي', phone: '01133344455', service: 'صبغة شعر', price: 500, paid: 150, status: 'confirmed', source: 'حجز أونلاين', note: 'معاها عريسها، محتاجة وقت أطول شوية.' },
  { id: 11, staff: 's3', from: '17:00', to: '18:00', client: 'أميرة جمال', phone: '01255566677', service: 'تنظيف وتقشير البشرة', price: 250, paid: 0, status: 'pending', source: 'حجز أونلاين', note: '' },
];

const STATUS_AR = { pending: 'مستني تأكيد', confirmed: 'مؤكد', arrived: 'وصل', noshow: 'عدم حضور', paid: 'مدفوع' };
const money = (n) => new Intl.NumberFormat('en-US').format(n) + ' ج.م';
const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const yOf = (t) => ((mins(t) - DAY_START * 60) / 60) * HOUR;
const hOf = (a, b) => Math.max(34, ((mins(b) - mins(a)) / 60) * HOUR - 4);

const week = ['الأحد 3', 'الاثنين 4', 'الثلاثاء 5', 'الأربعاء 6', 'الخميس 7', 'الجمعة 8', 'السبت 9'];
const todayIdx = 0;

function renderCalendar() {
  const cal = document.getElementById('cal');
  cal.style.setProperty('--cols', staff.length);
  const head = `
    <div class="cal-head">
      <div class="cell"><small>التوقيت</small></div>
      ${staff.map((s) => `
        <div class="cell ${todayIdx === 0 ? 'today' : ''}">
          <b><span class="staffname"><span class="dot" style="background:${s.color}"></span>${s.name}</span></b>
          <small>${bookings.filter((b) => b.staff === s.id).length} حجز · ${money(bookings.filter((b) => b.staff === s.id).reduce((a, b) => a + b.price, 0))}</small>
        </div>`).join('')}
    </div>`;

  const times = [];
  for (let h = DAY_START; h < DAY_END; h++) times.push(`<div class="num">${String(h).padStart(2, '0')}:00</div>`);

  const cols = staff.map((s) => `
    <div class="col ${todayIdx === 0 ? 'today' : ''}">
      ${bookings.filter((b) => b.staff === s.id).map((b) => `
        <button class="block ${b.status} ${mins(b.to) - mins(b.from) <= 30 ? 'tiny' : mins(b.to) - mins(b.from) < 60 ? 'short' : ''}" data-b="${b.id}" style="top:${yOf(b.from)}px;height:${hOf(b.from, b.to)}px">
          <div class="trow"><span class="t num">${b.from} — ${b.to}</span><span class="money num">${b.paid >= b.price ? 'مدفوع' : 'متبقي ' + money(b.price - b.paid)}</span></div>
          <div class="who">${b.client}</div>
          <div class="svc">${b.service}</div>
        </button>`).join('')}
    </div>`).join('');

  const now = new Date();
  const nowTop = ((now.getHours() + now.getMinutes() / 60) - DAY_START) * HOUR;
  const showNow = nowTop > 0 && nowTop < (DAY_END - DAY_START) * HOUR;

  cal.innerHTML = head + `<div class="cal-body">
      <div class="times">${times.join('')}</div>
      ${cols}
      ${showNow ? `<div class="nowline" style="top:${nowTop}px"><span class="num">${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}</span></div>` : ''}
    </div>`;

  cal.querySelectorAll('[data-b]').forEach((el) => el.addEventListener('click', () => openSheet(Number(el.dataset.b))));
}

function openSheet(id) {
  const b = bookings.find((x) => x.id === id);
  if (!b) return;
  const s = staff.find((x) => x.id === b.staff);
  const remaining = b.price - b.paid;
  const sheet = document.getElementById('sheet');
  sheet.innerHTML = `
    <button class="btn sm ghost close" data-close>✕</button>
    <div class="client">
      <span class="ini">${b.client.trim().charAt(0)}</span>
      <span>
        <b>${b.client}</b>
        <a class="num" href="#">${b.phone}</a>
      </span>
    </div>
    <div class="chiprow">
      <span class="tag ${b.status}">${STATUS_AR[b.status]}</span>
      <span class="tag ghost">${b.source}</span>
      <span class="tag ghost num">${b.from} — ${b.to}</span>
    </div>
    <div class="rows">
      <div><span>الخدمة</span><b>${b.service}</b></div>
      <div><span>الفريق</span><b>${s.name}</b></div>
      <div><span>السعر</span><b class="num">${money(b.price)}</b></div>
      <div><span>المدفوع</span><b class="num">${money(b.paid)}</b></div>
      <div class="remain"><span>المتبقي</span><b class="num">${remaining > 0 ? money(remaining) : 'خلص'}</b></div>
    </div>
    ${b.note ? `<div class="note-box"><div class="k">ملاحظة للفريق</div><p>${b.note}</p></div>` : ''}
    <div class="acts">
      <button class="btn primary">تحصيل ${remaining > 0 ? money(remaining) : ''}</button>
      <button class="btn">تأجيل الموعد</button>
      <button class="btn">وصل</button>
      <button class="btn danger">إلغاء الحجز</button>
    </div>`;
  show(sheet);
  sheet.querySelector('[data-close]').addEventListener('click', hide);
}

function openDrawer(step = 1) {
  const drawer = document.getElementById('drawer');
  const chosen = { service: 'صبغة شعر', price: 450, time: '12:00' };
  const services = [
    ['صبغة شعر', '90 دقيقة', 450], ['قص وتصفيف', '45 دقيقة', 180],
    ['تنظيف وتقشير البشرة', '60 دقيقة', 250], ['حلاقة الدقن', '30 دقيقة', 80],
  ];
  const slots = ['09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30', '13:00', '14:30', '15:00', '16:00', '16:30'];

  drawer.innerHTML = `
    <div class="dhead">
      <h2>حجز جديد</h2>
      <div class="spacer"></div>
      <button class="btn sm ghost" data-close>✕</button>
    </div>
    <div class="dbody">
      <div class="steps">
        <div class="${step === 1 ? 'on' : ''}"><i></i>الخدمة</div>
        <div class="${step === 2 ? 'on' : ''}"><i></i>الوقت</div>
        <div class="${step === 3 ? 'on' : ''}"><i></i>العميل</div>
      </div>
      ${step === 1 ? `
        <div style="display:grid;gap:8px">
          ${services.map(([n, d, p], i) => `<button class="opt ${i === 0 ? 'on' : ''}"><span>${n}<small>${d}</small></span><b class="num">${money(p)}</b></button>`).join('')}
        </div>
        <div class="field"><span>الفريق</span>
          <select><option>سارة</option><option>منى</option><option>أحمد</option></select>
        </div>`
      : step === 2 ? `
        <div class="slotgrid">${slots.map((t, i) => `<button class="num ${i === 5 ? 'on' : ''}">${t}</button>`).join('')}</div>`
      : `
        <div class="field"><span>اسم العميل</span><input placeholder="جاي من غير ميعاد" /></div>
        <div class="field"><span>الموبايل</span><input placeholder="01xxxxxxxxx" inputmode="tel" dir="ltr" /></div>
        <div class="field"><span>ملاحظة للفريق (اختياري)</span><input placeholder="مثال: بشرة حساسة" /></div>`}
    </div>
    <div class="dfoot">
      <div class="totalbar"><span>الإجمالي · ${chosen.service} ${chosen.time}</span><b class="num">${money(chosen.price)}</b></div>
      <button class="btn primary wide">${step === 3 ? 'تأكيد الحجز' : 'التالي'}</button>
    </div>`;
  show(drawer);
  drawer.querySelector('[data-close]').addEventListener('click', hide);
}

function show(el) {
  document.getElementById('scrim').hidden = false;
  el.hidden = false;
}
function hide() {
  document.getElementById('scrim').hidden = true;
  document.getElementById('sheet').hidden = true;
  document.getElementById('drawer').hidden = true;
}

renderCalendar();
document.getElementById('new-booking').addEventListener('click', () => openDrawer(1));
document.getElementById('scrim').addEventListener('click', hide);

const q = new URLSearchParams(location.search);
if (q.get('sheet')) openSheet(Number(q.get('sheet')) || 1);
if (q.get('new')) openDrawer(Number(q.get('new')) || 1);
