/* Sahlahaly Menu — sample data for the public demo.
   Fictional restaurant (مطعم النخلة). Nothing here touches a real venue. */

export const RID = 'demo-elnakhla';
const PH = p => 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co/storage/v1/object/public/menu-photos/' + p;
const now = Date.now();
const at = (minsAgo) => new Date(now - minsAgo * 60000).toISOString();
const day = (n) => new Date(now - n * 86400000).toISOString().slice(0, 10);

export const restaurant = {
  id: RID, slug: 'elnakhla', name_ar: 'مطعم النخلة', name_en: 'Al Nakhla',
  currency: 'EGP', is_demo: true, plan: 'pro', timezone: 'Africa/Cairo',
  primary_color: '#C1613A', accent_color: '#8A3B22',
  logo_url: null, cover_url: null, phone: '0100 000 0000', address_note: 'المعادي، القاهرة',
  settings: { service_charge: 0, tax_percent: 0, accept_orders: true, printing: false }
};

export const categories = [
  { id: 'cat-grill', restaurant_id: RID, name_ar: 'مشويات', name_en: 'Grills', icon: '🔥', sort_order: 1, is_active: true },
  { id: 'cat-main', restaurant_id: RID, name_ar: 'أطباق', name_en: 'Mains', icon: '🍚', sort_order: 2, is_active: true },
  { id: 'cat-drink', restaurant_id: RID, name_ar: 'مشروبات', name_en: 'Drinks', icon: '🥤', sort_order: 3, is_active: true },
  { id: 'cat-sweet', restaurant_id: RID, name_ar: 'حلويات', name_en: 'Desserts', icon: '🍮', sort_order: 4, is_active: true }
];

const dish = (id, cat, ar, en, dar, den, price, img, sort, avail = true) => ({
  id, restaurant_id: RID, category_id: cat, name_ar: ar, name_en: en, description_ar: dar, description_en: den,
  price, is_available: avail, sort_order: sort, images: img ? [PH(img)] : [], station: cat === 'cat-grill' ? 'grill' : 'kitchen'
});

export const products = [
  dish('p1', 'cat-grill', 'كفتة مشوية', 'Grilled kofta', 'كفتة لحمة بلدي مشوية على الفحم مع طحينة وعيش بلدي', 'Charcoal grilled beef kofta with tahini and baladi bread', 190, 'elnakhla/a523e9d1-c016-4e95-ab69-b110c345ca94-1796822783425.webp', 1),
  dish('p2', 'cat-grill', 'ريش ضاني', 'Lamb chops', 'ريش ضاني مشوية على الفحم، مع رز وخضار سوتيه', 'Charcoal lamb chops with rice and sautéed vegetables', 320, null, 2),
  dish('p3', 'cat-grill', 'نص فرخة مشوية', 'Half grilled chicken', 'فرخة بلدي متبلة ومشوية، مع ثومية ومخلل', 'Marinated free-range chicken with garlic sauce and pickles', 165, null, 3),
  dish('p4', 'cat-grill', 'طاجن بطاطس', 'Potato tagine', 'طاجن بطاطس باللحمة في الفرن', 'Baked potato tagine with beef', 145, null, 4),
  dish('p5', 'cat-main', 'رز بالخلطة', 'Spiced rice', 'رز بالخلطة بالمكسرات والبهارات', 'Rice with nuts and spices', 55, null, 1),
  dish('p6', 'cat-main', 'مكرونة بشاميل', 'Béchamel pasta', 'مكرونة بشاميل باللحمة المفرومة والجبنة', 'Béchamel pasta with minced beef and cheese', 90, null, 2),
  dish('p7', 'cat-main', 'سلطة بلدي', 'Baladi salad', 'سلطة بلدي طازجة، طماطم وخيار وبصل وفلقل وبقدونس', 'Fresh tomato, cucumber, onion, pepper and parsley salad', 40, null, 3),
  dish('p8', 'cat-drink', 'عصير مانجو', 'Mango juice', 'عصير مانجو طبيعي بالفواكه الطازجة', 'Fresh mango juice', 45, null, 1),
  dish('p9', 'cat-drink', 'مشروب غازي', 'Soft drink', 'مشروب غازي مبرد', 'Chilled soft drink', 20, null, 2),
  dish('p10', 'cat-sweet', 'أم علي', 'Om Ali', 'أم علي بالمكسرات والقشطة', 'Om Ali with nuts and cream', 75, null, 1),
  dish('p11', 'cat-main', 'محشي كرنب', 'Stuffed cabbage', 'محشي كرنب بالرز واللحمة', 'Cabbage leaves stuffed with rice and beef', 85, null, 4, false)
];

export const option_groups = [
  { id: 'og1', restaurant_id: RID, product_id: 'p2', name_ar: 'درجة التسوية', name_en: 'Doneness', is_required: true, min_select: 1, max_select: 1, sort_order: 1 },
  { id: 'og2', restaurant_id: RID, product_id: 'p8', name_ar: 'سكر', name_en: 'Sugar', is_required: false, min_select: 0, max_select: 1, sort_order: 1 }
];
export const option_items = [
  { id: 'oi1', group_id: 'og1', name_ar: 'ميديوم', name_en: 'Medium', price_delta: 0, sort_order: 1, is_available: true },
  { id: 'oi2', group_id: 'og1', name_ar: 'ويل دان', name_en: 'Well done', price_delta: 0, sort_order: 2, is_available: true },
  { id: 'oi3', group_id: 'og2', name_ar: 'زيادة سكر', name_en: 'Extra sugar', price_delta: 0, sort_order: 1, is_available: true }
];

const CUSTOMERS = [
  ['أحمد سيد', '0100 111 2233'], ['منة الله حسن', '0111 222 3344'], ['كريم فؤاد', '0122 333 4455'],
  ['سارة عبد الله', '0100 444 5566'], ['يوسف شريف', '0115 555 6677'], ['نور محمود', '0106 666 7788'],
  ['مصطفى عادل', '0128 777 8899'], ['هبة رمضان', '0100 888 9900'], ['عمر خالد', '0114 999 0011'],
  ['دينا سمير', '0127 101 2020'], ['حسام الدين', '0101 202 3030'], ['ملك إبراهيم', '0112 303 4040']
];

export const orders = CUSTOMERS.slice(0, 12).map((c, i) => {
  const status = ['new', 'new', 'preparing', 'preparing', 'ready', 'completed', 'completed', 'completed', 'completed', 'completed', 'cancelled', 'completed'][i];
  const type = ['dine_in', 'delivery', 'takeaway', 'dine_in', 'delivery', 'dine_in', 'takeaway', 'delivery', 'dine_in', 'delivery', 'dine_in', 'takeaway'][i];
  const subtotal = [190, 365, 235, 320, 130, 275, 90, 410, 165, 220, 75, 355][i];
  const fee = type === 'delivery' ? 25 : 0;
  return {
    id: 'o' + (i + 1), restaurant_id: RID, number: 1041 + i, customer_name: c[0], customer_phone: c[1],
    customer_id: 'cu' + (i + 1), type, status, table_id: type === 'dine_in' ? 't' + ((i % 8) + 1) : null,
    table_label: type === 'dine_in' ? 'طاولة ' + ((i % 8) + 1) : null,
    subtotal, delivery_fee: fee, tax: 0, total: subtotal + fee, items: 2 + (i % 3),
    note: i === 2 ? 'من غير بصل' : null, created_at: at(18 + i * 47)
  };
});

export const order_items = orders.flatMap((o, i) => {
  const a = products[i % 6], b = products[(i + 4) % products.length];
  const rows = [{ id: o.id + '-1', order_id: o.id, name_ar: a.name_ar, name_en: a.name_en, qty: 1, price: a.price, total: a.price }];
  if (o.subtotal > a.price) rows.push({ id: o.id + '-2', order_id: o.id, name_ar: b.name_ar, name_en: b.name_en, qty: 1, price: b.price, total: b.price });
  return rows;
});

export const dining_tables = Array.from({ length: 8 }, (_, i) => ({
  id: 't' + (i + 1), restaurant_id: RID, label: String(i + 1), seats: i < 4 ? 2 : 4,
  status: i === 2 ? 'reserved' : 'free', reserved_name: i === 2 ? 'أسرة فؤاد' : null,
  reserved_phone: i === 2 ? '0122 333 4455' : null, reserved_at: i === 2 ? at(-120) : null,
  qr_token: 'tbl' + (i + 1)
}));

export const customers = CUSTOMERS.concat([
  ['إيهاب مصطفى', '0110 121 3141'], ['رنا وليد', '0103 141 5161'], ['طه عبد الرحمن', '0118 161 7181'],
  ['سلمى فتحي', '0109 181 9202'], ['أمير نبيل', '0116 202 1222'], ['جنى هشام', '0102 222 3242']
]).map((c, i) => ({
  id: 'cu' + (i + 1), restaurant_id: RID, name: c[0], phone: c[1],
  email: i < 6 ? 'guest' + (i + 1) + '@example.com' : null,
  points: [420, 180, 75, 640, 0, 260, 95, 1210, 40, 330, 0, 210, 88, 150, 0, 505, 620, 30][i] || 0,
  visits: 1 + (i % 9), total_spent: 180 + i * 145, level_id: i % 7 === 0 ? 'lv3' : i % 3 === 0 ? 'lv2' : 'lv1',
  created_at: at(600 + i * 1200), last_visit_at: at(30 + i * 90)
}));

export const loyalty_settings = { restaurant_id: RID, mode: 'points', points_per_egp: 1, welcome_points: 50, is_active: true, stamp_goal: 8 };
export const loyalty_cards = customers.slice(0, 8).map((c, i) => ({
  id: 'lc' + (i + 1), customer_id: c.id, restaurant_id: RID, stamps: (i * 3) % 8, points: c.points,
  created_at: c.created_at, updated_at: at(60 + i * 40)
}));
export const rewards = [
  { id: 'rw1', restaurant_id: RID, name_ar: 'مشروب مجاني', name_en: 'Free drink', points_cost: 150, is_active: true },
  { id: 'rw2', restaurant_id: RID, name_ar: 'طبق حلويات', name_en: 'Free dessert', points_cost: 300, is_active: true },
  { id: 'rw3', restaurant_id: RID, name_ar: 'خصم ٥٠ جنيه', name_en: 'EGP 50 off', points_cost: 500, is_active: true }
];
export const levels = [
  { id: 'lv1', restaurant_id: RID, name_ar: 'فضي', name_en: 'Silver', min_points: 0, multiplier: 1 },
  { id: 'lv2', restaurant_id: RID, name_ar: 'ذهبي', name_en: 'Gold', min_points: 300, multiplier: 1.2 },
  { id: 'lv3', restaurant_id: RID, name_ar: 'بلاتيني', name_en: 'Platinum', min_points: 1000, multiplier: 1.5 }
];
export const stamp_campaigns = [
  { id: 'sc1', restaurant_id: RID, name_ar: 'كارت ٨ أختام', name_en: '8-stamp card', goal: 8, reward_ar: 'طبق مجاني', reward_en: 'Free dish', is_active: true, created_at: at(4000) }
];
export const stamp_transactions = customers.slice(0, 5).map((c, i) => ({
  id: 'st' + (i + 1), restaurant_id: RID, customer_id: c.id, kind: 'earn', delta: 1, order_id: 'o' + (i + 1), created_at: at(40 + i * 60)
}));
export const point_transactions = customers.slice(0, 6).map((c, i) => ({
  id: 'pt' + (i + 1), restaurant_id: RID, customer_id: c.id, delta: i % 3 === 0 ? -150 : 60,
  reason_ar: i % 3 === 0 ? 'استبدال مكافأة' : 'طلب', created_at: at(50 + i * 70)
}));

export const offers = [
  { id: 'of1', restaurant_id: RID, name_ar: '٢٠٪ على المشويات', name_en: '20% off grills', code: 'GRILL20', kind: 'percent', value: 20, is_active: true, created_at: at(2000) },
  { id: 'of2', restaurant_id: RID, name_ar: 'توصيل مجاني فوق ٣٠٠', name_en: 'Free delivery over 300', code: 'FREEDEL', kind: 'delivery', value: 0, is_active: true, created_at: at(1200) },
  { id: 'of3', restaurant_id: RID, name_ar: 'حلو مجاني مع كل وجبة', name_en: 'Free dessert with every meal', code: 'SWEET', kind: 'gift', value: 0, is_active: false, created_at: at(600) }
];

export const reviews = [
  { id: 'rv1', restaurant_id: RID, customer_name: 'أحمد سيد', rating: 5, status: 'approved', comment_ar: 'الكفتة تحفة والتوصيل أسرع من المتوقع.', created_at: at(90) },
  { id: 'rv2', restaurant_id: RID, customer_name: 'منة الله حسن', rating: 4, status: 'pending', comment_ar: 'الأكل حلو بس كنت أتمنى الرز يكون سخن أكتر.', created_at: at(300) },
  { id: 'rv3', restaurant_id: RID, customer_name: 'كريم فؤاد', rating: 5, status: 'approved', comment_ar: 'أفضل ريش ضاني في المعادي.', created_at: at(900) },
  { id: 'rv4', restaurant_id: RID, customer_name: 'سارة عبد الله', rating: 3, status: 'rejected', comment_ar: 'الطلب اتأخر شوية.', created_at: at(1400) }
];

export const notifications = [
  { id: 'n1', restaurant_id: RID, kind: 'order', title_ar: 'طلب جديد #1041', body_ar: 'أحمد سيد · استلام من الفرع · ١٩٠ ج.م', is_read: false, created_at: at(18) },
  { id: 'n2', restaurant_id: RID, kind: 'review', title_ar: 'تقييم جديد', body_ar: 'منة الله حسن قيّمت المطعم ٤ نجوم', is_read: false, created_at: at(300) },
  { id: 'n3', restaurant_id: RID, kind: 'loyalty', title_ar: 'استبدال نقاط', body_ar: 'عمر خالد استبدل ١٥٠ نقطة', is_read: true, created_at: at(700) },
  { id: 'n4', restaurant_id: RID, kind: 'system', title_ar: 'تقارير الأسبوع جاهزة', body_ar: 'شوف ملخص الأسبوع في التحليلات', is_read: true, created_at: at(1500) }
];

export const members = [
  { id: 'm1', restaurant_id: RID, name: 'Dev Mathew', email: 'owner@example.com', role: 'owner', created_at: at(9000) },
  { id: 'm2', restaurant_id: RID, name: 'هاني', email: 'hany@example.com', role: 'staff', created_at: at(3000) }
];

export const audit_logs = [
  { id: 'al1', restaurant_id: RID, action: 'order.status', detail_ar: 'طلب #1045 اتغيّر لـ جاهز', created_at: at(60) },
  { id: 'al2', restaurant_id: RID, action: 'product.update', detail_ar: 'سعر كفتة مشوية اتعدّل', created_at: at(400) },
  { id: 'al3', restaurant_id: RID, action: 'menu.publish', detail_ar: 'المنيو اتنشر', created_at: at(1000) }
];

const daily = Array.from({ length: 30 }, (_, i) => {
  const d = 29 - i;
  const base = 1800 + Math.round(Math.sin(i / 3) * 420) + ((i * 137) % 380);
  return { day: day(d), revenue: base, orders: 8 + (i % 7) };
});
const totalRev = daily.reduce((s, d) => s + d.revenue, 0);
const totalOrders = daily.reduce((s, d) => s + d.orders, 0);

export const analytics = {
  period: { today: daily[29].revenue, month: totalRev, today_orders: daily[29].orders, week: Math.round(totalRev / 4) },
  totals: { orders: totalOrders, revenue: totalRev, aov: Math.round(totalRev / totalOrders), avg_order: Math.round(totalRev / totalOrders) },
  customers: { total: customers.length, active: 11, new: 9, repeat_rate: 46 },
  loyalty: { members: 18, active: 11 },
  traffic: { menu_views: 4820, qr_scans: 1360, site_views: 2210 },
  daily, by_type: { dine_in: 38, takeaway: 27, delivery: 35 },
  top_products: [
    { name: 'كفتة مشوية', revenue: 9500, qty: 50 },
    { name: 'ريش ضاني', revenue: 8000, qty: 25 },
    { name: 'مكرونة بشاميل', revenue: 4500, qty: 50 },
    { name: 'رز بالخلطة', revenue: 2200, qty: 40 }
  ],
  recent_orders: orders.slice(0, 5),
  points_issued: 3820, points_redeemed: 1450, rewards_redeemed: 12,
  hours: Array.from({ length: 12 }, (_, i) => ({ hour: i + 12, orders: 3 + ((i * 5) % 9) }))
};

export const TABLES = {
  restaurants: [restaurant], categories, products, option_groups, option_items, orders, order_items,
  dining_tables, customers, loyalty_cards, rewards, levels, stamp_campaigns, stamp_transactions,
  point_transactions, loyalty_settings: [loyalty_settings], offers, reviews, notifications, members, audit_logs
};

export const RPCS = {
  my_restaurants: [{ restaurant_id: RID, role: 'owner', name_ar: restaurant.name_ar, name_en: restaurant.name_en, is_demo: true }],
  analytics: () => analytics,
  plan_of: { plan: 'pro', is_demo: true },
  publish_stats: { views: 2210, scans: 1360, orders: 92, days: 30 },
  seed_loyalty_starter: { ok: true },
  adjust_points: { ok: true },
  add_staff: { ok: true }
};
