// Customer component (PDF 3.5 and 3.6). Every write is a Milestone 2 procedure call.
// The customer id always comes from the session, never from the request.
import { Router } from 'express';
import { exec, query, one, transaction, cairoNow, p, T } from '../db.js';
import { wrap, parse, f, z, requireRole } from '../http.js';
import { sendResult } from '../messages.js';

const r = Router();
r.use(requireRole('customer'));

const me = (req) => [p('cid', T.Int, req.user.id)];

const forbidden = (res, message = 'This is not one of your records.') =>
  res.status(403).json({ ok: false, code: -3, message });

// ---------- Home / profile ----------
r.get('/home', wrap(async (req, res) => {
  const [profile, vouchers, favorites, recommended, favBusinesses] = await Promise.all([
    one('SELECT * FROM dbo.h_CustomerProfile(@cid)', me(req)),
    query('SELECT * FROM dbo.h_MyVouchers(@cid) ORDER BY expiry_date', me(req)),
    query('SELECT * FROM dbo.My_Favorites(@cid)', me(req)),
    query('SELECT * FROM dbo.Recommended_Products(@cid)', me(req)),
    query('SELECT * FROM dbo.t_MyFavoriteBusinesses(@cid)', me(req)),
  ]);
  res.json({ profile, vouchers, favorites, recommended, favorite_businesses: favBusinesses });
}));

// ---------- Search & browse ----------
r.get('/search', wrap(async (req, res) => {
  const q = parse(z.object({ q: z.string().trim().min(1, 'Type a business name to search.').max(100) }), req.query, res); if (!q) return;
  res.json(await query('SELECT * FROM dbo.Search_Platform(@cid, @kw) ORDER BY priority, business_id', [
    ...me(req), p('kw', T.VarChar(100), q.q),
  ]));
}));

r.get('/nearby', wrap(async (req, res) => {
  const q = parse(z.object({ category: z.string().trim().min(1, 'Choose a category.').max(50) }), req.query, res); if (!q) return;
  const prof = await one('SELECT active_address_id FROM dbo.h_CustomerProfile(@cid)', me(req));
  if (!prof?.active_address_id) {
    return res.status(422).json({ ok: false, code: -1, message: 'Add a delivery address first, then browse by category.' });
  }
  const rows = await query(`SELECT n.*, rs.avg_rating, rs.ratings_count
      FROM dbo.Nearby_Businesses_By_Category(@aid, @cat) n
      LEFT JOIN BusinessRatingsSummary rs ON rs.business_id = n.business_id
      ORDER BY n.same_zone DESC, n.zone_avg_delivery_time, n.business_id`, [
    p('aid', T.Int, prof.active_address_id), p('cat', T.VarChar(50), q.category),
  ]);
  res.json(rows);
}));

// ---------- Addresses ----------
r.get('/addresses', wrap(async (req, res) => {
  res.json(await query('SELECT * FROM dbo.h_MyAddresses(@cid) ORDER BY is_active DESC, address_id', me(req)));
}));

const addressBody = z.object({ description: f.text(150, 'the address'), zone_id: f.id });

r.post('/addresses', wrap(async (req, res) => {
  const b = parse(addressBody, req.body, res); if (!b) return;
  const { rc } = await exec('Add_Customer_Address', [
    p('customer_id', T.Int, req.user.id), p('description', T.VarChar(150), b.description), p('zone_id', T.Int, b.zone_id),
  ]);
  sendResult(res, 'addAddress', rc);
}));

r.put('/addresses/:id', wrap(async (req, res) => {
  const prm = parse(z.object({ id: f.id }), req.params, res); if (!prm) return;
  const b = parse(addressBody, req.body, res); if (!b) return;
  const { rc } = await exec('Update_Delete_Customer_Address', [
    p('customer_id', T.Int, req.user.id), p('address_id', T.Int, prm.id),
    p('description', T.VarChar(150), b.description), p('zone_id', T.Int, b.zone_id), p('action', T.VarChar(20), 'Update'),
  ]);
  sendResult(res, 'updateAddress', rc);
}));

r.delete('/addresses/:id', wrap(async (req, res) => {
  const prm = parse(z.object({ id: f.id }), req.params, res); if (!prm) return;
  const { rc } = await exec('Update_Delete_Customer_Address', [
    p('customer_id', T.Int, req.user.id), p('address_id', T.Int, prm.id),
    p('description', T.VarChar(150), null), p('zone_id', T.Int, null), p('action', T.VarChar(20), 'Delete'),
  ]);
  sendResult(res, 'deleteAddress', rc);
}));

r.post('/addresses/:id/activate', wrap(async (req, res) => {
  const prm = parse(z.object({ id: f.id }), req.params, res); if (!prm) return;
  const { rc } = await exec('Change_Active_Address', [p('customer_id', T.Int, req.user.id), p('new_address_id', T.Int, prm.id)]);
  sendResult(res, 'activeAddress', rc);
}));

// ---------- Cards ----------
r.get('/cards', wrap(async (req, res) => {
  res.json(await query('SELECT * FROM dbo.h_MyCards(@cid) ORDER BY card_id', me(req)));
}));

r.post('/cards', wrap(async (req, res) => {
  const b = parse(z.object({
    card_no: z.string().regex(/^\d{16}$/, 'The card number must have exactly 16 digits.'),
    card_holder_name: f.text(100, 'the card holder name'),
    expiration_date: f.date,
  }), req.body, res); if (!b) return;
  const { rc } = await exec('Add_Card', [
    p('customer_id', T.Int, req.user.id), p('card_no', T.Char(16), b.card_no),
    p('card_holder_name', T.VarChar(100), b.card_holder_name), p('expiration_date', T.Date, b.expiration_date),
  ]);
  sendResult(res, 'addCard', rc);
}));

// ---------- Cart ----------
async function activeCartId(req) {
  const row = await one('SELECT dbo.h_MyActiveCart(@cid) AS cart_id', me(req));
  return row?.cart_id ?? null;
}

async function cartView(req) {
  const [profile, cartId] = await Promise.all([
    one('SELECT * FROM dbo.h_CustomerProfile(@cid)', me(req)),
    activeCartId(req),
  ]);
  let items = [];
  if (cartId) items = await query('SELECT * FROM dbo.h_CartItems(@cart) ORDER BY business_id, product_name', [p('cart', T.Int, cartId)]);
  const zone = profile?.active_zone_id
    ? await one('SELECT delivery_fee FROM h_ZoneList WHERE zone_id = @z', [p('z', T.Int, profile.active_zone_id)])
    : null;
  return { cart_id: cartId, items, profile, zone_delivery_fee: zone?.delivery_fee ?? null };
}

r.get('/cart', wrap(async (req, res) => { res.json(await cartView(req)); }));

r.post('/cart', wrap(async (req, res) => {
  const { rc } = await exec('Create_Cart', [p('customer_id', T.Int, req.user.id)]);
  sendResult(res, 'createCart', rc, { cart: rc === 0 ? await cartView(req) : undefined });
}));

r.post('/cart/items', wrap(async (req, res) => {
  const b = parse(z.object({
    product_id: f.id,
    quantity: z.coerce.number().int().min(1, 'Choose a quantity of at least 1.').max(10, 'You can order at most 10 of one product. Lower the quantity.'),
    notes: f.optText(255),
  }), req.body, res); if (!b) return;

  let cartId = await activeCartId(req);
  if (!cartId) {
    const created = await exec('Create_Cart', [p('customer_id', T.Int, req.user.id)]);
    if (created.rc !== 0) return sendResult(res, 'createCart', created.rc);
    cartId = await activeCartId(req);
  }
  const { rc } = await exec('Add_To_Cart', [
    p('cart_id', T.Int, cartId), p('product_id', T.Int, b.product_id),
    p('quantity', T.Int, b.quantity), p('notes', T.VarChar(255), b.notes),
  ]);
  sendResult(res, 'addToCart', rc, { cart: rc === 0 ? await cartView(req) : undefined });
}));

// Change a quantity: Remove_From_Cart then Add_To_Cart with the new quantity, atomically.
r.put('/cart/items/:pid', wrap(async (req, res) => {
  const prm = parse(z.object({ pid: f.id }), req.params, res); if (!prm) return;
  const b = parse(z.object({
    quantity: z.coerce.number().int().min(1, 'Choose a quantity of at least 1.').max(10, 'You can order at most 10 of one product. Lower the quantity.'),
    notes: f.optText(255),
  }), req.body, res); if (!b) return;
  const cartId = await activeCartId(req);
  if (!cartId) return sendResult(res, 'removeFromCart', -1);
  const current = await one('SELECT notes FROM dbo.h_CartItems(@cart) WHERE product_id = @pid', [p('cart', T.Int, cartId), p('pid', T.Int, prm.pid)]);
  if (!current) return sendResult(res, 'removeFromCart', -1);
  // Keep the existing note unless the request explicitly sends a new one.
  const notes = Object.prototype.hasOwnProperty.call(req.body ?? {}, 'notes') ? b.notes : current.notes;

  const result = await transaction(async (run) => {
    const rem = await run('Remove_From_Cart', [p('cart_id', T.Int, cartId), p('product_id', T.Int, prm.pid)]);
    if (rem.rc !== 0) return { rc: rem.rc, action: 'removeFromCart', rollback: true };
    const add = await run('Add_To_Cart', [
      p('cart_id', T.Int, cartId), p('product_id', T.Int, prm.pid), p('quantity', T.Int, b.quantity), p('notes', T.VarChar(255), notes),
    ]);
    if (add.rc !== 0) return { rc: add.rc, action: 'addToCart', rollback: true };
    return { rc: 0, action: 'addToCart' };
  });
  sendResult(res, result.rc === 0 ? 'addToCart' : result.action, result.rc, {
    message: result.rc === 0 ? 'Your cart was updated.' : undefined,
    cart: await cartView(req),
  });
}));

r.delete('/cart/items/:pid', wrap(async (req, res) => {
  const prm = parse(z.object({ pid: f.id }), req.params, res); if (!prm) return;
  const cartId = await activeCartId(req);
  if (!cartId) return sendResult(res, 'removeFromCart', -1);
  const { rc } = await exec('Remove_From_Cart', [p('cart_id', T.Int, cartId), p('product_id', T.Int, prm.pid)]);
  sendResult(res, 'removeFromCart', rc, { cart: await cartView(req) });
}));

// "What exactly will I pay, and why?": per business subtotal, delivery fee per business,
// and the voucher discount from Calculate_Voucher_Discount.
r.get('/cart/quote', wrap(async (req, res) => {
  const q = parse(z.object({ voucher_id: f.optId }), req.query, res); if (!q) return;
  const view = await cartView(req);
  const fee = Number(view.zone_delivery_fee ?? 0);
  const groups = new Map();
  for (const it of view.items) {
    const g = groups.get(it.business_id) || { business_id: it.business_id, business_name: it.business_name, items: [], subtotal: 0, delivery_fee: fee };
    g.items.push(it);
    g.subtotal = +(g.subtotal + Number(it.line_total)).toFixed(2);
    groups.set(it.business_id, g);
  }
  const subtotal = +[...groups.values()].reduce((s, g) => s + g.subtotal, 0).toFixed(2);
  const fees = +(fee * groups.size).toFixed(2);
  let discount = 0;
  if (q.voucher_id) {
    const own = await one('SELECT voucher_id FROM dbo.h_MyVouchers(@cid) WHERE voucher_id = @v', [...me(req), p('v', T.Int, q.voucher_id)]);
    if (!own) return res.status(422).json({ ok: false, code: -3, message: 'This voucher is not one of your usable vouchers.' });
    const d = await one('SELECT dbo.Calculate_Voucher_Discount(@v, @s) AS d', [p('v', T.Int, q.voucher_id), p('s', T.Money, subtotal)]);
    discount = Number(d?.d ?? 0);
  }
  res.json({
    ...view,
    businesses: [...groups.values()],
    subtotal, delivery_fees: fees, discount,
    total: +(subtotal + fees - discount).toFixed(2),
  });
}));

r.post('/checkout', wrap(async (req, res) => {
  const b = parse(z.object({
    payment_method: z.enum(['Cash', 'Card', 'Wallet'], { message: 'Choose Cash, Card or Wallet.' }),
    card_id: f.optId,
    voucher_id: f.optId,
  }), req.body, res); if (!b) return;
  if (b.payment_method === 'Card' && !b.card_id) {
    return res.status(400).json({ ok: false, code: -7, message: 'Choose one of your saved cards, or add a card first.' });
  }
  const cartId = await activeCartId(req);
  if (!cartId) return sendResult(res, 'checkout', -9);
  const { rc } = await exec('Checkout_Cart', [
    p('cart_id', T.Int, cartId), p('voucher_id', T.Int, b.voucher_id ?? null),
    p('payment_method', T.VarChar(20), b.payment_method), p('card_id', T.Int, b.payment_method === 'Card' ? b.card_id : null),
  ]);
  let order = null;
  if (rc === 0) {
    order = await one('SELECT o.order_id FROM Orders o WHERE o.cart_id = @cart', [p('cart', T.Int, cartId)]);
  }
  sendResult(res, 'checkout', rc, { order_id: order?.order_id ?? null });
}));

// ---------- Vouchers ----------
r.get('/vouchers', wrap(async (req, res) => {
  res.json(await query('SELECT * FROM dbo.h_MyVouchers(@cid) ORDER BY expiry_date', me(req)));
}));

// ---------- Orders ----------
// Estimated arrival, predicted from data the database already has:
//  - not picked up yet: assigned_at + the business's expected_delivery_time
//  - picked up: picked_up_at + the zone's real average delivery time (ZoneDeliveryPerformance),
//    or half the expected time when the zone has no history yet.
function addMinutes(isoLocal, minutes) {
  const d = new Date(isoLocal + 'Z');
  d.setUTCMinutes(d.getUTCMinutes() + Math.round(minutes));
  return d.toISOString().slice(0, 19);
}

async function orderDetail(orderId) {
  const id = [p('oid', T.Int, orderId)];
  const [parts, items, header] = await Promise.all([
    query('SELECT * FROM dbo.h_OrderSubOrders(@oid) ORDER BY suborder_id', id),
    query('SELECT * FROM dbo.t_OrderItems(@oid) ORDER BY business_id, product_name', id),
    one('SELECT order_id, zone_id FROM Orders WHERE order_id = @oid', id),
  ]);
  const zone = header
    ? await one('SELECT avg_tracking_time FROM ZoneDeliveryPerformance WHERE zone_id = @z', [p('z', T.Int, header.zone_id)])
    : null;
  const zoneAvg = zone?.avg_tracking_time != null ? Number(zone.avg_tracking_time) : null;
  const now = cairoNow();
  const withEta = parts.map((s) => {
    let eta = null;
    if (s.status === 'Assigned' || s.status === 'Placed') {
      eta = addMinutes(s.assigned_at || now, s.expected_delivery_time);
    } else if (s.status === 'Picked Up') {
      eta = addMinutes(s.picked_up_at, zoneAvg ?? s.expected_delivery_time / 2);
    }
    if (eta && eta < now) eta = addMinutes(now, 5); // running late: next few minutes
    return { ...s, eta, zone_avg_delivery_time: zoneAvg };
  });
  return { suborders: withEta, items, now };
}

r.get('/orders', wrap(async (req, res) => {
  const orders = await query('SELECT * FROM dbo.My_Order_History(@cid) ORDER BY order_date DESC, order_id DESC', me(req));
  const live = orders.filter((o) => o.status === 'Placed' || o.status === 'In Progress');
  const details = await Promise.all(live.map((o) => orderDetail(o.order_id)));
  const etaById = new Map(live.map((o, i) => [o.order_id, details[i].suborders.map((s) => s.eta).filter(Boolean).sort().pop() || null]));
  res.json(orders.map((o) => ({ ...o, eta: etaById.get(o.order_id) ?? null })));
}));

async function ownsOrder(req, orderId) {
  const row = await one('SELECT dbo.t_OrderCustomer(@oid) AS cid', [p('oid', T.Int, orderId)]);
  return row?.cid === req.user.id;
}

r.get('/orders/:id', wrap(async (req, res) => {
  const prm = parse(z.object({ id: f.id }), req.params, res); if (!prm) return;
  if (!(await ownsOrder(req, prm.id))) return forbidden(res, 'This order is not yours.');
  const summary = await one('SELECT * FROM dbo.My_Order_History(@cid) WHERE order_id = @oid', [...me(req), p('oid', T.Int, prm.id)]);
  const payment = await one('SELECT amount, refunded_amount, method FROM Payment WHERE order_id = @oid', [p('oid', T.Int, prm.id)]);
  const detail = await orderDetail(prm.id);
  const refundable = payment ? +(Number(payment.amount) - Number(payment.refunded_amount)).toFixed(2) : 0;
  res.json({ ...summary, ...detail, payment, cancel_refund: refundable });
}));

r.post('/orders/:id/cancel', wrap(async (req, res) => {
  const prm = parse(z.object({ id: f.id }), req.params, res); if (!prm) return;
  if (!(await ownsOrder(req, prm.id))) return forbidden(res, 'This order is not yours.');
  const { rc } = await exec('Cancel_Order', [p('order_id', T.Int, prm.id)]);
  sendResult(res, 'cancelOrder', rc);
}));

r.post('/orders/:id/reorder', wrap(async (req, res) => {
  const prm = parse(z.object({ id: f.id }), req.params, res); if (!prm) return;
  const b = parse(z.object({ address_id: f.id }), req.body, res); if (!b) return;
  if (!(await ownsOrder(req, prm.id))) return forbidden(res, 'This order is not yours.');
  const { rc } = await exec('Reorder', [p('order_id', T.Int, prm.id), p('address_id', T.Int, b.address_id)]);
  sendResult(res, 'reorder', rc);
}));

async function ownsSubOrder(req, subId) {
  const row = await one('SELECT dbo.t_SubOrderCustomer(@sid) AS cid', [p('sid', T.Int, subId)]);
  return row?.cid === req.user.id;
}

r.post('/suborders/:id/feedback', wrap(async (req, res) => {
  const prm = parse(z.object({ id: f.id }), req.params, res); if (!prm) return;
  const b = parse(z.object({
    headline: f.text(100, 'a headline'),
    description: f.optText(500),
    rating: z.coerce.number().int().min(1, 'Choose a rating from 1 to 5.').max(5, 'Choose a rating from 1 to 5.'),
  }), req.body, res); if (!b) return;
  if (!(await ownsSubOrder(req, prm.id))) return forbidden(res, 'This order is not yours.');
  const { rc } = await exec('Submit_Feedback', [
    p('suborder_id', T.Int, prm.id), p('headline', T.VarChar(100), b.headline),
    p('description', T.VarChar(500), b.description), p('rating', T.Int, b.rating),
  ]);
  sendResult(res, 'feedback', rc);
}));

r.post('/suborders/:id/rate-rider', wrap(async (req, res) => {
  const prm = parse(z.object({ id: f.id }), req.params, res); if (!prm) return;
  const b = parse(z.object({ rating: z.coerce.number().int().min(1, 'Choose a rating from 1 to 5.').max(5, 'Choose a rating from 1 to 5.') }), req.body, res); if (!b) return;
  if (!(await ownsSubOrder(req, prm.id))) return forbidden(res, 'This order is not yours.');
  const { rc } = await exec('Rate_Rider', [p('suborder_id', T.Int, prm.id), p('rider_rating', T.Int, b.rating)]);
  sendResult(res, 'rateRider', rc);
}));

// ---------- Favorites ----------
r.post('/favorites', wrap(async (req, res) => {
  const b = parse(z.object({ item_id: f.id, item_type: z.enum(['Business', 'Product']) }), req.body, res); if (!b) return;
  const { rc } = await exec('Toggle_Favorite', [
    p('customer_id', T.Int, req.user.id), p('item_id', T.Int, b.item_id), p('item_type', T.VarChar(20), b.item_type),
  ]);
  sendResult(res, 'favorite', rc);
}));

export default r;
