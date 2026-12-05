// End-to-end API test: runs every component's main workflow against a freshly seeded database.
// Usage:  API_URL=http://localhost:4000 node test/api.test.js
// It CHANGES data (registers users, places orders): run it on a dev or test database only.
const API = (process.env.API_URL || 'http://localhost:4000').replace(/\/$/, '');
let passed = 0; let failed = 0;
const stamp = Date.now().toString(36).slice(-5);

async function call(method, path, { token, body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  return { status: res.status, data };
}

function check(name, cond, info) {
  if (cond) { passed++; console.log(`  ok   ${name}`); }
  else { failed++; console.log(`  FAIL ${name}`, info !== undefined ? JSON.stringify(info).slice(0, 300) : ''); }
}

async function login(role, username, password) {
  const r = await call('POST', '/api/auth/login', { body: { role, username, password } });
  return r.data?.token;
}

const today = new Date().toISOString().slice(0, 10);

console.log(`DeliGo API test against ${API}`);

// ---------- Public ----------
console.log('\nPublic');
{
  const h = await call('GET', '/api/health');
  check('health reaches the database', h.data?.db === true, h.data);
  const c = await call('GET', '/api/city');
  check('city lists non-rejected businesses', c.data?.businesses?.length >= 7 && !c.data.businesses.some((b) => b.status === 'Rejected'), c.data?.businesses?.length);
  check('city lists zones', c.data?.zones?.length >= 4);
  const b = await call('GET', '/api/businesses/1');
  check('business page has menu, rating and reviews', b.data?.menu?.length > 0 && b.data?.reviews?.length > 0 && b.data?.avg_rating != null, b.data);
  const rej = await call('GET', '/api/businesses/8');
  check('rejected business is hidden', rej.status === 404);
  const prot = await call('GET', '/api/customer/home');
  check('customer pages need a session', prot.status === 401);
}

// ---------- Auth ----------
console.log('\nAuth');
{
  const bad = await call('POST', '/api/auth/login', { body: { role: 'admin', username: 'mona.hassan', password: 'nope' } });
  check('wrong password -> "Wrong username or password"', bad.status === 401 && /Wrong username or password/.test(bad.data?.message), bad.data);
  const wrongRole = await call('POST', '/api/auth/login', { body: { role: 'customer', username: 'mona.hassan', password: 'Pass@001' } });
  check('admin cannot sign in as customer', wrongRole.status === 401);
  const blk = await call('POST', '/api/auth/login', { body: { role: 'customer', username: 'youssef.amin', password: 'Pass@021' } });
  check('blacklisted customer cannot sign in', blk.status === 401);
  const reg = await call('POST', '/api/auth/register/customer', { body: {
    first_name: 'Test', last_name: 'Customer', username: `t.cust.${stamp}`, password: 'Secret@1', email: `t.cust.${stamp}@mail.com`, phone: '01234567890' } });
  check('customer registers', reg.data?.ok === true, reg.data);
  const dup = await call('POST', '/api/auth/register/customer', { body: {
    first_name: 'Test', last_name: 'Customer', username: `t.cust.${stamp}`, password: 'Secret@1', email: `t.cust.${stamp}@mail.com`, phone: '01234567890' } });
  check('duplicate registration -> code -2 with message', dup.data?.code === -2 && /already taken/.test(dup.data?.message), dup.data);
  const badPhone = await call('POST', '/api/auth/register/customer', { body: {
    first_name: 'A', last_name: 'B', username: `x${stamp}`, password: 'Secret@1', email: `x${stamp}@m.com`, phone: '123' } });
  check('form validation rejects a short phone', badPhone.status === 400 && /11 digits/.test(badPhone.data?.message), badPhone.data);
  const t = await login('customer', `t.cust.${stamp}`, 'Secret@1');
  check('new customer can sign in', !!t);
  const pw = await call('POST', '/api/auth/password', { token: t, body: { old_password: 'Secret@1', new_password: 'Secret@2', new_password_repeat: 'Secret@2' } });
  check('change password (Change_Password)', pw.data?.ok === true, pw.data);
  check('new password works', !!(await login('customer', `t.cust.${stamp}`, 'Secret@2')));
}

// ---------- Customer ----------
console.log('\nCustomer (ahmed.salem, Maadi)');
const ahmed = await login('customer', 'ahmed.salem', 'Pass@017');
check('ahmed signs in', !!ahmed);
let newOrderId = null;
{
  const home = await call('GET', '/api/customer/home', { token: ahmed });
  check('home shows name, wallet and active address', home.data?.profile?.customer_name === 'Ahmed Salem' && home.data.profile.active_address, home.data?.profile);
  const s = await call('GET', '/api/customer/search?q=Pizza', { token: ahmed });
  check('Search_Platform finds Pizza Roma', s.data?.[0]?.business_name === 'Pizza Roma', s.data);
  const n = await call('GET', '/api/customer/nearby?category=Desserts', { token: ahmed });
  check('Nearby_Businesses_By_Category returns rows', Array.isArray(n.data) && n.data.length > 0, n.data);
  const cart = await call('GET', '/api/customer/cart', { token: ahmed });
  check('active cart with seed items', cart.data?.items?.length === 2, cart.data);
  const add = await call('POST', '/api/customer/cart/items', { token: ahmed, body: { product_id: 5, quantity: 2, notes: 'Extra cheese' } });
  check('Add_To_Cart (second business)', add.data?.ok === true, add.data);
  const zoneErr = await call('POST', '/api/customer/cart/items', { token: ahmed, body: { product_id: 11, quantity: 1 } });
  check('other zone -> code -5 with message', zoneErr.data?.code === -5 && /does not deliver/.test(zoneErr.data?.message), zoneErr.data);
  const tooMany = await call('POST', '/api/customer/cart/items', { token: ahmed, body: { product_id: 5, quantity: 9 } });
  check('more than 10 -> code -6', tooMany.data?.code === -6, tooMany.data);
  const qty = await call('PUT', '/api/customer/cart/items/5', { token: ahmed, body: { quantity: 3 } });
  check('change quantity (Remove + Add in one transaction)', qty.data?.ok === true && qty.data.cart.items.find((i) => i.product_id === 5)?.quantity === 3 && qty.data.cart.items.find((i) => i.product_id === 5)?.notes === 'Extra cheese', qty.data);
  const rem = await call('DELETE', '/api/customer/cart/items/8', { token: ahmed });
  check('Remove_From_Cart', rem.data?.ok === true && rem.data.cart.items.length === 2, rem.data);
  const vouchers = await call('GET', '/api/customer/vouchers', { token: ahmed });
  const welcome = vouchers.data?.find((v) => v.promo_code === 'WELCOME50');
  check('usable vouchers listed', !!welcome, vouchers.data);
  const quote = await call('GET', `/api/customer/cart/quote?voucher_id=${welcome?.voucher_id}`, { token: ahmed });
  // 1 Koshary Large (60) + 3 Margherita (100) = 360; 2 businesses x 20 = 40; voucher 50 -> 350
  check('quote: per-business breakdown, fees and voucher', quote.data?.businesses?.length === 2 && quote.data.subtotal === 360 && quote.data.delivery_fees === 40 && quote.data.discount === 50 && quote.data.total === 350, quote.data);
  const cards = await call('GET', '/api/customer/cards', { token: ahmed });
  check('cards show last 4 digits only', cards.data?.every((c) => !('card_no' in c) && c.last_four_digits?.length === 4), cards.data);
  const noCard = await call('POST', '/api/customer/checkout', { token: ahmed, body: { payment_method: 'Card', card_id: 2 } });
  check('expired card -> code -7', noCard.data?.code === -7, noCard.data);
  const co = await call('POST', '/api/customer/checkout', { token: ahmed, body: { payment_method: 'Card', card_id: 1, voucher_id: welcome?.voucher_id } });
  check('Checkout_Cart places the order', co.data?.ok === true && co.data.order_id, co.data);
  newOrderId = co.data?.order_id;
  const orders = await call('GET', '/api/customer/orders', { token: ahmed });
  const mine = orders.data?.find((o) => o.order_id === newOrderId);
  check('order history shows the new order with an ETA', mine?.total_amount === 350 && !!mine.eta, mine);
  const det = await call('GET', `/api/customer/orders/${newOrderId}`, { token: ahmed });
  check('order detail: 2 parts, riders assigned, items', det.data?.suborders?.length === 2 && det.data.suborders.every((s) => s.rider_name) && det.data.items.length === 2, det.data);
  const other = await call('GET', '/api/customer/orders/3', { token: ahmed });
  check("cannot open another customer's order", other.status === 403);
  const fav = await call('POST', '/api/customer/favorites', { token: ahmed, body: { item_id: 2, item_type: 'Business' } });
  check('Toggle_Favorite business', fav.data?.ok === true, fav.data);
  const addr = await call('POST', '/api/customer/addresses', { token: ahmed, body: { description: 'Test Street 1', zone_id: 4 } });
  check('Add_Customer_Address becomes active', addr.data?.ok === true, addr.data);
  const addrs = await call('GET', '/api/customer/addresses', { token: ahmed });
  const back = addrs.data?.find((a) => a.address_id === 1);
  const act = await call('POST', `/api/customer/addresses/${back?.address_id}/activate`, { token: ahmed });
  check('Change_Active_Address back to Maadi', act.data?.ok === true, act.data);
  const newAddr = addrs.data?.find((a) => a.description === 'Test Street 1');
  const del = await call('DELETE', `/api/customer/addresses/${newAddr?.address_id}`, { token: ahmed });
  check('delete an unused address', del.data?.ok === true, del.data);
  const delUsed = await call('DELETE', '/api/customer/addresses/1', { token: ahmed });
  check('address with orders -> code -4', delUsed.data?.code === -4, delUsed.data);
  const card = await call('POST', '/api/customer/cards', { token: ahmed, body: { card_no: '4242424242424242', card_holder_name: 'Ahmed Salem', expiration_date: '2031-01-31' } });
  check('Add_Card', card.data?.ok === true, card.data);
}

// ---------- Rider ----------
console.log('\nRider (ali.ibrahim)');
{
  const ali = await login('rider', 'ali.ibrahim', 'Pass@012');
  check('rider signs in', !!ali);
  const home = await call('GET', '/api/rider/home', { token: ali });
  const d = home.data?.deliveries?.find((x) => x.order_id === newOrderId);
  check('new delivery appears in My_Active_Deliveries', !!d, home.data?.deliveries);
  const early = await call('POST', `/api/rider/deliveries/${d?.delivery_id}/delivered`, { token: ali });
  check('deliver before pick-up -> code -4', early.data?.code === -4, early.data);
  const pu = await call('POST', `/api/rider/deliveries/${d?.delivery_id}/picked-up`, { token: ali });
  check('Mark_Picked_Up', pu.data?.ok === true, pu.data);
  const dl = await call('POST', `/api/rider/deliveries/${d?.delivery_id}/delivered`, { token: ali });
  check('Mark_Delivered', dl.data?.ok === true, dl.data);
  const notMine = await call('POST', '/api/rider/deliveries/12/picked-up', { token: ali });
  check("cannot move another rider's delivery", notMine.status === 403);
  const perf = await call('GET', `/api/rider/performance?from=2026-01-01&to=${today}`, { token: ali });
  check('My_Earnings / My_Rating_Summary / My_Delivery_History', perf.data?.earnings && perf.data.rating && Array.isArray(perf.data.history), perf.data);
  const av = await call('POST', '/api/rider/availability', { token: ali, body: { is_available: true } });
  check('Set_Rider_Availability', av.data?.ok === true, av.data);
}

// ---------- Customer feedback after delivery ----------
console.log('\nCustomer feedback');
{
  const det = await call('GET', `/api/customer/orders/${newOrderId}`, { token: ahmed });
  const delivered = det.data?.suborders?.find((s) => s.status === 'Delivered');
  const cancel = await call('POST', `/api/customer/orders/${newOrderId}/cancel`, { token: ahmed });
  check('cancel after a part was picked up -> code -4', cancel.data?.code === -4, cancel.data);
  const fb = await call('POST', `/api/customer/suborders/${delivered?.suborder_id}/feedback`, { token: ahmed, body: { headline: 'Lovely', description: 'Hot and fast', rating: 5 } });
  check('Submit_Feedback', fb.data?.ok === true, fb.data);
  const rr = await call('POST', `/api/customer/suborders/${delivered?.suborder_id}/rate-rider`, { token: ahmed, body: { rating: 5 } });
  check('Rate_Rider', rr.data?.ok === true, rr.data);
  const again = await call('POST', `/api/customer/suborders/${delivered?.suborder_id}/rate-rider`, { token: ahmed, body: { rating: 4 } });
  check('rate twice -> code -2', again.data?.code === -2, again.data);
  const re = await call('POST', '/api/customer/orders/1/reorder', { token: ahmed, body: { address_id: 1 } });
  check('Reorder to an address with an open cart -> -2 or ok', re.data?.ok === true || re.data?.code === -2, re.data);
}

// ---------- Partner ----------
console.log('\nPartner');
{
  const tarek = await login('partner', 'tarek.fouad', 'Pass@004');
  check('partner signs in', !!tarek);
  const home = await call('GET', '/api/partner/home', { token: tarek });
  check('h_MyBusiness shows Koshary El Tahrir', home.data?.business?.business_name === 'Koshary El Tahrir', home.data);
  const add = await call('POST', '/api/partner/products', { token: tarek, body: { name: `Test Plate ${stamp}`, category: 'Main Dishes', price: 70, is_available: true } });
  check('Upsert_Product (new)', add.data?.ok === true, add.data);
  const prods = await call('GET', '/api/partner/products', { token: tarek });
  const tp = prods.data?.find((x) => x.product_name === `Test Plate ${stamp}`);
  const edit = await call('PUT', `/api/partner/products/${tp?.product_id}`, { token: tarek, body: { name: `Test Plate ${stamp}`, category: 'Main Dishes', price: 75, is_available: true } });
  check('Upsert_Product (edit)', edit.data?.ok === true, edit.data);
  const disc = await call('POST', `/api/partner/products/${tp?.product_id}/discount`, { token: tarek, body: { discount_amount: 50 } });
  check('discount above 50% -> code -1 with message', disc.data?.code === -1 && /50%/.test(disc.data?.message), disc.data);
  const disc2 = await call('POST', `/api/partner/products/${tp?.product_id}/discount`, { token: tarek, body: { discount_amount: 10 } });
  check('Set_Product_Promotion', disc2.data?.ok === true, disc2.data);
  const off = await call('POST', `/api/partner/products/${tp?.product_id}/availability`, { token: tarek, body: { is_available: false } });
  check('Toggle_Product_Status', off.data?.ok === true, off.data);
  const steal = await call('PUT', '/api/partner/products/5', { token: tarek, body: { name: 'Hacked', category: 'Pizza', price: 1, is_available: true } });
  check("cannot edit another partner's product", steal.status === 403);
  const upd = await call('PUT', '/api/partner/business', { token: tarek, body: { phone: '02299999999', link_website: 'www.koshary.example' } });
  check('Update_Business_Info', upd.data?.ok === true, upd.data);
  const perf = await call('GET', `/api/partner/performance?from=2026-01-01&to=${today}`, { token: tarek });
  check('BusinessSalesReport / BusinessFeedbackOverview', perf.data?.sales?.length > 0 && perf.data.feedback, perf.data);
  const again = await call('POST', '/api/partner/business', { token: tarek, body: { name: 'Second', zone_id: 1, opening_hour: '09:00', closing_hour: '22:00', expected_delivery_time: 30, business_type: 'Pharmacy', pharmacy_type: 'Retail' } });
  check('second business -> code -2', again.data?.code === -2, again.data);

  const reg = await call('POST', '/api/auth/register/partner', { body: {
    first_name: 'Nadia', last_name: 'Kamel', username: `t.part.${stamp}`, password: 'Secret@1', email: `t.part.${stamp}@mail.com`, phone: '01234567891' } });
  check('Partner_Register', reg.data?.ok === true, reg.data);
  const np = await login('partner', `t.part.${stamp}`, 'Secret@1');
  const rb = await call('POST', '/api/partner/business', { token: np, body: {
    name: `Heliopolis Bistro ${stamp}`, description: 'Test bistro', zone_id: 4, opening_hour: '00:00', closing_hour: '00:00',
    expected_delivery_time: 35, phone: '02212345678', business_type: 'Restaurant', cuisine_type: 'French', food_category: 'Bistro' } });
  check('Register_Business (pending)', rb.data?.ok === true, rb.data);
}

// ---------- Admin ----------
console.log('\nAdmin');
{
  const mona = await login('admin', 'mona.hassan', 'Pass@001');
  check('super admin signs in', !!mona);
  const home = await call('GET', '/api/admin/home', { token: mona });
  check('dashboard: profile, health, reconcile', home.data?.profile?.role === 'Super Admin' && home.data.health && Array.isArray(home.data.mismatches), home.data);
  const pend = await call('GET', '/api/admin/pending', { token: mona });
  const bistro = pend.data?.find((b) => b.business_name === `Heliopolis Bistro ${stamp}`);
  check('PendingBusinessApprovals lists the new business', !!bistro, pend.data);
  const ap = await call('POST', `/api/admin/businesses/${bistro?.business_id}/approve`, { token: mona });
  check('Approve_Business', ap.data?.ok === true, ap.data);
  const city = await call('GET', '/api/city');
  check('approved business appears in the city', city.data?.businesses?.some((b) => b.business_id === bistro?.business_id && b.status === 'Active'));
  const sus = await call('POST', `/api/admin/businesses/${bistro?.business_id}/suspend`, { token: mona, body: { reason: 'Test suspension' } });
  check('Suspend_Business', sus.data?.ok === true, sus.data);
  const rein = await call('POST', `/api/admin/businesses/${bistro?.business_id}/reinstate`, { token: mona });
  check('Reinstate_Business', rein.data?.ok === true, rein.data);
  const list = await call('GET', '/api/admin/businesses?status=Active&type=Restaurant', { token: mona });
  check('allBusinessProfiles filtered', list.data?.length > 0 && list.data.every((b) => b.status === 'Active' && b.business_type === 'Restaurant'), list.data);
  const z = await call('POST', '/api/admin/zones', { token: mona, body: { zone_name: `Dokki ${stamp}`, delivery_fee: 18 } });
  check('Create_Zone', z.data?.ok === true, z.data);
  const zones = await call('GET', '/api/admin/zones', { token: mona });
  const dz = zones.data?.find((x) => x.zone_name === `Dokki ${stamp}`);
  const fee = await call('PUT', `/api/admin/zones/${dz?.zone_id}/fee`, { token: mona, body: { delivery_fee: 22 } });
  check('Update_Zone_Fee', fee.data?.ok === true, fee.data);
  const ad = await call('POST', '/api/admin/admins', { token: mona, body: {
    first_name: 'Zed', last_name: 'Admin', username: `t.adm.${stamp}`, password: 'Secret@1', email: `t.adm.${stamp}@mail.com`, phone: '01234567892', role: 'Zone Admin', zone_id: 1 } });
  check('Create_Admin (Zone Admin)', ad.data?.ok === true, ad.data);
  const admins = await call('GET', '/api/admin/admins', { token: mona });
  const za = admins.data?.find((a) => a.username === `t.adm.${stamp}`);
  const mv = await call('POST', `/api/admin/admins/${za?.admin_id}/zone`, { token: mona, body: { zone_id: 2 } });
  check('Assign_Admin_Zone', mv.data?.ok === true, mv.data);
  const v = await call('POST', '/api/admin/vouchers', { token: mona, body: { customer_id: 19, promo_code: `T${stamp}`, is_percentage: true, amount: 15, expiry_date: '2030-12-31' } });
  check('Issue_Voucher names the customer', v.data?.ok === true && /Omar Khaled/.test(v.data.message), v.data);
  const vdup = await call('POST', '/api/admin/vouchers', { token: mona, body: { customer_id: 19, promo_code: `T${stamp}`, is_percentage: true, amount: 15, expiry_date: '2030-12-31' } });
  check('duplicate promo code -> code -2', vdup.data?.code === -2, vdup.data);
  const bl = await call('POST', '/api/admin/customers/23/blacklist', { token: mona, body: { reason: 'Test' } });
  check('Blacklist_Customer', bl.data?.ok === true, bl.data);
  const lift = await call('DELETE', '/api/admin/customers/23/blacklist', { token: mona });
  check('Lift_Customer_Blacklist', lift.data?.ok === true, lift.data);
  const karim = await login('admin', 'karim.adel', 'Pass@002');
  const liftOther = await call('DELETE', '/api/admin/customers/21/blacklist', { token: mona });
  check('only the admin who blacklisted can lift -> -3', liftOther.data?.code === -3, liftOther.data);
  const zoneAdminReinstate = await call('POST', '/api/admin/businesses/6/reinstate', { token: karim });
  check('Zone Admin cannot reinstate -> -3', zoneAdminReinstate.data?.code === -3, zoneAdminReinstate.data);
  const cmp = await call('GET', `/api/admin/zone-comparison?from=2026-01-01&to=${today}`, { token: mona });
  check('zone comparison', cmp.data?.length >= 4 && cmp.data.some((x) => x.number_of_orders > 0), cmp.data);
  const rev = await call('GET', '/api/admin/revenue?date=2026-09-01', { token: mona });
  check('Daily_Revenue_Report', rev.data?.length > 0, rev.data);
  const riders = await call('GET', `/api/admin/riders?from=2026-01-01&to=${today}`, { token: mona });
  check('TopRiders / RiderPerformanceSummary', riders.data?.top?.length > 0 && riders.data.all.length > 0, riders.data);
  const mk = await call('GET', '/api/admin/market', { token: mona });
  check('TopSellingProducts / BusinessRatingsSummary', mk.data?.top?.length > 0 && mk.data.ratings.length > 0, mk.data);
  const ords = await call('GET', '/api/admin/orders', { token: mona });
  check('all orders', ords.data?.length >= 9, ords.data?.length);
  const custAsAdmin = await call('GET', '/api/admin/home', { token: ahmed });
  check('customer cannot open admin pages', custAsAdmin.status === 403);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
