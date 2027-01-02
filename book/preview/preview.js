/* Public booking page preview: business page plus the three steps on one
   screen — service, staff and time together, then details, then confirmation. */

const money = (n) => new Intl.NumberFormat('en-US').format(n) + ' ج.م';

const services = [
  { id: 's1', name: 'صبغة شعر', min: 90, price: 450, desc: 'صبغة كاملة باللون اللي تختاره، بمنتج آمن على فروة الرأس.' },
  { id: 's2', name: 'قص وتصفيف الشعر', min: 45, price: 180, desc: 'قص وتصفيف يناسب شكل الوش، بموس مع كمان.' },
  { id: 's3', name: 'تنظيف وتقشير البشرة', min: 60, price: 250, desc: 'تنظيف عميق وتقشير للبشرة مع ترطيب في الآخر.' },
  { id: 's4', name: 'حلاقة الدقن', min: 30, price: 80, desc: 'حلاقة وتحديد للحية بالموس مع كمادات دافئة وترطيب.' },
];
const team = [
  { id: 't1', name: 'سارة', color: '#6ef0d0' },
  { id: 't2', name: 'منى', color: '#9fb8ff' },
  { id: 't3', name: 'أحمد', color: '#f4c26b' },
];
const slots = ['10:00', '10:45', '11:30', '12:15', '13:00', '14:30', '15:15', '16:00', '16:45', '17:30', '18:15', '19:00'];

const step = Number(new URLSearchParams(location.search).get('step') || 2);
const holder = document.getElementById('step-holder');

const chosen = { service: services[0], staff: team[0], time: '11:30' };
const deposit = Math.round(chosen.service.price * 0.3);

function stepline(active) {
  return `<div class="stepline">
    <span class="${active >= 2 ? 'on' : ''}"><b>1</b>الخدمة والوقت</span>
    <span class="${active >= 3 ? 'on' : ''}"><b>2</b>بياناتك</span>
    <span class="${active >= 4 ? 'on' : ''}"><b>3</b>التأكيد</span>
  </div>`;
}

function summary(extra = '') {
  return `<aside class="panel summary">
    <h2>ملخص الحجز</h2>
    <div class="line"><span>الخدمة</span><b>${chosen.service.name}</b></div>
    <div class="line"><span>الفريق</span><b>${chosen.staff.name}</b></div>
    <div class="line"><span>الموعد</span><b class="num">الأحد 3 يناير · ${chosen.time}</b></div>
    <div class="line"><span>المدة</span><b class="num">${chosen.service.min} دقيقة</b></div>
    <div class="line grand"><span>الإجمالي</span><b class="num">${money(chosen.service.price)}</b></div>
    <div class="line"><span>المقدم المطلوب</span><b class="num">${money(deposit)}</b></div>
    ${extra}
    <button class="btn primary wide">${step === 2 ? 'كمّل بياناتك' : 'تأكيد الحجز'}</button>
    <p class="muted" style="font-size:.82rem;text-align:center">الإلغاء متاح قبل الموعد بـ 6 ساعات من غير أي رسوم.</p>
  </aside>`;
}

if (step === 2) {
  holder.innerHTML = stepline(2) + `<div class="split3">
    <div style="display:grid;gap:18px">
      <section class="panel">
        <h2>اختار الخدمة</h2>
        <div class="svc-list">
          ${services.map((s) => `<div class="svc-row ${s.id === chosen.service.id ? 'on' : ''}">
            <span><b>${s.name}</b><small>${s.min} دقيقة · ${s.desc}</small></span>
            <span class="price num">${money(s.price)}</span>
          </div>`).join('')}
        </div>
      </section>

      <section class="panel">
        <h2>الفريق</h2>
        <div class="team">
          ${team.map((t) => `<span class="m" style="${t.id === chosen.staff.id ? 'border-color:rgba(110,240,208,.55);background:rgba(110,240,208,.10)' : ''}"><i style="background:${t.color};color:#04211c">${t.name.charAt(0)}</i>${t.name}</span>`).join('')}
        </div>
      </section>

      <section class="panel">
        <h2>اختار اليوم</h2>
        <div class="month">
          ${['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'].map((d) => `<div class="dow">${d}</div>`).join('')}
          ${Array.from({ length: 35 }, (_, i) => {
            const day = i - 2;
            const mute = day < 1 || day > 31;
            const on = day === 3;
            return `<button class="num ${mute ? 'mute' : ''} ${on ? 'on' : ''}">${mute ? '' : day}</button>`;
          }).join('')}
        </div>
        <h2 style="margin-top:22px">اختار الوقت <span class="muted" style="font-family:var(--font);font-size:.82rem;font-weight:400">· الأحد 3 يناير · المواعيد اللي بتستوعب 90 دقيقة</span></h2>
        <div class="slotgrid">
          ${slots.map((t) => `<button class="num ${t === chosen.time ? 'on' : ''}">${t}</button>`).join('')}
        </div>
      </section>
    </div>
    ${summary()}
  </div>`;
}

if (step === 3) {
  holder.innerHTML = stepline(3) + `<div class="split3">
    <section class="panel">
      <h2>بياناتك</h2>
      <div style="display:grid;gap:14px">
        <label class="field"><span>الاسم</span><input value="منة الله سامي" /></label>
        <label class="field"><span>الموبايل</span><input value="01099887766" inputmode="tel" dir="ltr" /></label>
        <label class="field"><span>الإيميل (اختياري)</span><input placeholder="لو عايز الفاتورة على الإيميل" dir="ltr" /></label>
        <label class="field"><span>ملاحظة للصالون (اختياري)</span><input placeholder="مثال: بشرة حساسة" /></label>
        <label class="checkline"><input type="checkbox" checked /><span>موافق على سياسة الحجز والإلغاء: الإلغاء قبل الموعد بـ 6 ساعات، والمقدم غير مسترد لو الحجز اتلغى بعد كده.</span></label>
      </div>
    </section>
    ${summary()}
  </div>`;
}

if (step === 4) {
  holder.innerHTML = stepline(4) + `<div class="split3">
    <section class="panel">
      <div class="confirm-ic">✓</div>
      <h2 style="margin-top:14px">تم استلام طلب الحجز</h2>
      <p class="muted">الصالون هيراجع الطلب ويأكدلك، وهتلاقي التفاصيل في صفحة حجوزاتي.</p>
      <div class="code num">BK-48EE1C042</div>
      <div class="rows" style="margin-top:14px">
        <div><span>الخدمة</span><b>${chosen.service.name}</b></div>
        <div><span>الفريق</span><b>${chosen.staff.name}</b></div>
        <div><span>الموعد</span><b class="num">الأحد 3 يناير · ${chosen.time}</b></div>
        <div class="total"><span>الإجمالي</span><b class="num">${money(chosen.service.price)}</b></div>
        <div class="remain"><span>المقدم المطلوب</span><b class="num">${money(deposit)}</b></div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">
        <button class="btn primary">أضف للتقويم</button>
        <button class="btn">تأجيل الموعد</button>
        <button class="btn ghost">إلغاء الحجز</button>
      </div>
      <p class="muted" style="font-size:.84rem;margin-top:12px">التأجيل والإلغاء من غير حساب — بنفس الكود والموبايل.</p>
    </section>
    <aside class="panel summary">
      <h2>إيه اللي بعد كده</h2>
      <p class="muted" style="font-size:.92rem">هيوصلك تأكيد من الصالون. لو الحجز عليه مقدم، هتلاقي بيانات التحويل في صفحة حجوزاتي وبعدها ترفع صورة التحويل.</p>
      <div class="line"><span>الحجز</span><b class="num">BK-48EE1C042</b></div>
      <div class="line"><span>حالة الحجز</span><b>مستني تأكيد الصالون</b></div>
    </aside>
  </div>`;
}
