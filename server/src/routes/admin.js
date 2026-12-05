// Admin component (PDF 3.2 and 3.3). Super Admin-only rules are enforced by the procedures
// themselves (they return -3); the website also hides those actions from Zone Admins.
import { Router } from 'express';
import { exec, query, one, cairoNow, p, T } from '../db.js';
import { wrap, parse, f, z, requireRole } from '../http.js';
import { sendResult } from '../messages.js';

const r = Router();
r.use(requireRole('admin'));

const me = (req) => [p('aid', T.Int, req.user.id)];
const idParam = z.object({ id: f.id });
const range = z.object({ from: f.date, to: f.date });
const badRange = (res) => res.status(400).json({ ok: false, code: -1, message: 'The start date must be before the end date.' });

// ---------- Home: profile + platform dashboard ----------
r.get('/home', wrap(async (req, res) => {
  const [profile, health, mismatches, pending] = await Promise.all([
    one('SELECT * FROM dbo.h_AdminProfile(@aid)', me(req)),
    one('SELECT * FROM dbo.Platform_Health_Snapshot()'),
    query('SELECT * FROM dbo.Reconcile_Order_Totals() ORDER BY order_id'),
    query('SELECT COUNT(*) AS n FROM PendingBusinessApprovals'),
  ]);
  res.json({ profile, health, mismatches, pending_count: pending[0]?.n ?? 0, now: cairoNow() });
}));

// ---------- Businesses ----------
r.get('/pending', wrap(async (_req, res) => {
  res.json(await query('SELECT * FROM PendingBusinessApprovals ORDER BY business_id'));
}));

r.get('/businesses', wrap(async (req, res) => {
  const q = parse(z.object({
    status: z.enum(['', 'Active', 'Pending', 'Suspended', 'Rejected']).optional(),
    type: z.enum(['', 'Restaurant', 'Pharmacy']).optional(),
  }), req.query, res); if (!q) return;
  const rows = await query(`SELECT a.*, s.suspension_reason
      FROM allBusinessProfiles a LEFT JOIN h_SuspendedBusinesses s ON s.business_id = a.business_id
      WHERE (@status IS NULL OR a.status = @status) AND (@type IS NULL OR a.business_type = @type)
      ORDER BY a.business_id`, [
    p('status', T.VarChar(20), q.status || null), p('type', T.VarChar(20), q.type || null),
  ]);
  res.json(rows);
}));

for (const [path, proc, action, extra] of [
  ['approve', 'Approve_Business', 'approve', 'admin_id'],
  ['reject', 'Reject_Business', 'reject', 'admin_id'],
  ['reinstate', 'Reinstate_Business', 'reinstate', 'super_admin_id'],
]) {
  r.post(`/businesses/:id/${path}`, wrap(async (req, res) => {
    const prm = parse(idParam, req.params, res); if (!prm) return;
    const { rc } = await exec(proc, [p('business_id', T.Int, prm.id), p(extra, T.Int, req.user.id)]);
    sendResult(res, action, rc);
  }));
}

r.post('/businesses/:id/suspend', wrap(async (req, res) => {
  const prm = parse(idParam, req.params, res); if (!prm) return;
  const b = parse(z.object({ reason: f.text(255, 'a reason') }), req.body, res); if (!b) return;
  const { rc } = await exec('Suspend_Business', [
    p('business_id', T.Int, prm.id), p('admin_id', T.Int, req.user.id), p('reason', T.VarChar(255), b.reason),
  ]);
  sendResult(res, 'suspend', rc);
}));

// ---------- Admins (Super Admin) ----------
r.get('/admins', wrap(async (_req, res) => {
  res.json(await query('SELECT * FROM h_AdminList ORDER BY admin_id'));
}));

r.post('/admins', wrap(async (req, res) => {
  const b = parse(z.object({
    first_name: f.name30('the first name'), middle_name: f.optName30, last_name: f.name30('the last name'),
    username: f.username, password: f.password, email: f.email, phone: f.phone, dob: f.optDate,
    role: z.enum(['Super Admin', 'Zone Admin'], { message: 'Choose a role.' }), zone_id: f.optId,
  }), req.body, res); if (!b) return;
  const { rc } = await exec('Create_Admin', [
    p('first_name', T.VarChar(30), b.first_name), p('middle_name', T.VarChar(30), b.middle_name),
    p('last_name', T.VarChar(30), b.last_name), p('username', T.VarChar(30), b.username),
    p('password', T.VarChar(30), b.password), p('email', T.VarChar(100), b.email), p('phone', T.Char(11), b.phone),
    p('dob', T.Date, b.dob), p('role', T.VarChar(20), b.role),
    p('zone_id', T.Int, b.role === 'Zone Admin' ? b.zone_id : null), p('super_admin_id', T.Int, req.user.id),
  ]);
  sendResult(res, 'createAdmin', rc);
}));

r.post('/admins/:id/zone', wrap(async (req, res) => {
  const prm = parse(idParam, req.params, res); if (!prm) return;
  const b = parse(z.object({ zone_id: f.id }), req.body, res); if (!b) return;
  const { rc } = await exec('Assign_Admin_Zone', [
    p('admin_id', T.Int, prm.id), p('zone_id', T.Int, b.zone_id), p('super_admin_id', T.Int, req.user.id),
  ]);
  sendResult(res, 'assignZone', rc);
}));

// ---------- Customers, vouchers, blacklist ----------
r.get('/customers', wrap(async (_req, res) => {
  res.json(await query('SELECT * FROM h_CustomerList ORDER BY customer_id'));
}));

r.get('/vouchers', wrap(async (_req, res) => {
  res.json(await query(`SELECT v.*, c.customer_name FROM ActiveVouchers v
      LEFT JOIN h_CustomerList c ON c.customer_id = v.customer_id ORDER BY v.expiry_date, v.voucher_id`));
}));

r.post('/vouchers', wrap(async (req, res) => {
  const b = parse(z.object({
    customer_id: f.id,
    promo_code: z.string().trim().min(1, 'Enter a promo code.').max(30, 'The promo code can have at most 30 characters.')
      .regex(/^[A-Za-z0-9_-]+$/, 'Use only letters, digits, dashes and underscores in the promo code.'),
    is_percentage: f.bool,
    amount: z.coerce.number().gt(0, 'The amount must be above 0.'),
    expiry_date: f.date,
  }), req.body, res); if (!b) return;
  const { rc } = await exec('Issue_Voucher', [
    p('customer_id', T.Int, b.customer_id), p('promo_code', T.VarChar(30), b.promo_code.toUpperCase()),
    p('is_percentage', T.Bit, b.is_percentage), p('amount', T.Money, b.amount),
    p('expiry_date', T.Date, b.expiry_date), p('admin_id', T.Int, req.user.id),
  ]);
  let message;
  if (rc === 0) {
    const c = await one('SELECT customer_name FROM h_CustomerList WHERE customer_id = @c', [p('c', T.Int, b.customer_id)]);
    message = `The voucher ${b.promo_code.toUpperCase()} was issued to ${c?.customer_name ?? 'the customer'}.`;
  }
  sendResult(res, 'issueVoucher', rc, { message });
}));

r.get('/blacklist', wrap(async (_req, res) => {
  res.json(await query('SELECT * FROM h_BlacklistedCustomers ORDER BY customer_id'));
}));

r.post('/customers/:id/blacklist', wrap(async (req, res) => {
  const prm = parse(idParam, req.params, res); if (!prm) return;
  const b = parse(z.object({ reason: f.text(255, 'a reason') }), req.body, res); if (!b) return;
  const { rc } = await exec('Blacklist_Customer', [
    p('customer_id', T.Int, prm.id), p('admin_id', T.Int, req.user.id), p('reason', T.VarChar(255), b.reason),
  ]);
  sendResult(res, 'blacklist', rc);
}));

r.delete('/customers/:id/blacklist', wrap(async (req, res) => {
  const prm = parse(idParam, req.params, res); if (!prm) return;
  const { rc } = await exec('Lift_Customer_Blacklist', [p('customer_id', T.Int, prm.id), p('admin_id', T.Int, req.user.id)]);
  sendResult(res, 'liftBlacklist', rc);
}));

// ---------- Zones ----------
r.get('/zones', wrap(async (_req, res) => {
  res.json(await query(`SELECT z.zone_id, z.zone_name, z.delivery_fee, bz.business_count,
      zp.delivery_count, zp.avg_tracking_time
      FROM h_ZoneList z
      LEFT JOIN BusinessesPerZone bz ON bz.zone_id = z.zone_id
      LEFT JOIN ZoneDeliveryPerformance zp ON zp.zone_id = z.zone_id
      ORDER BY z.zone_id`));
}));

r.post('/zones', wrap(async (req, res) => {
  const b = parse(z.object({ zone_name: f.text(50, 'the zone name'), delivery_fee: f.money }), req.body, res); if (!b) return;
  const { rc } = await exec('Create_Zone', [
    p('zone_name', T.VarChar(50), b.zone_name), p('delivery_fee', T.Money, b.delivery_fee), p('super_admin_id', T.Int, req.user.id),
  ]);
  sendResult(res, 'createZone', rc);
}));

r.put('/zones/:id/fee', wrap(async (req, res) => {
  const prm = parse(idParam, req.params, res); if (!prm) return;
  const b = parse(z.object({ delivery_fee: f.money }), req.body, res); if (!b) return;
  const { rc } = await exec('Update_Zone_Fee', [
    p('zone_id', T.Int, prm.id), p('new_fee', T.Money, b.delivery_fee), p('super_admin_id', T.Int, req.user.id),
  ]);
  sendResult(res, 'zoneFee', rc);
}));

// Zone comparison for a date range: BusinessesPerZone + ZoneDeliveryPerformance + ZoneOrderReport.
r.get('/zone-comparison', wrap(async (req, res) => {
  const q = parse(range, req.query, res); if (!q) return;
  if (q.from > q.to) return badRange(res);
  res.json(await query(`SELECT z.zone_id, z.zone_name, z.delivery_fee, bz.business_count,
      zp.delivery_count, zp.avg_tracking_time, rep.number_of_orders, rep.avg_order_total, rep.platform_commission
      FROM h_ZoneList z
      LEFT JOIN BusinessesPerZone bz ON bz.zone_id = z.zone_id
      LEFT JOIN ZoneDeliveryPerformance zp ON zp.zone_id = z.zone_id
      OUTER APPLY dbo.ZoneOrderReport(z.zone_id, @from, @to) rep
      ORDER BY z.zone_id`, [p('from', T.Date, q.from), p('to', T.Date, q.to)]));
}));

r.get('/revenue', wrap(async (req, res) => {
  const q = parse(z.object({ date: f.date }), req.query, res); if (!q) return;
  res.json(await query('SELECT * FROM dbo.Daily_Revenue_Report(@d) ORDER BY zone_name, business_type', [p('d', T.Date, q.date)]));
}));

r.get('/riders', wrap(async (req, res) => {
  const q = parse(range, req.query, res); if (!q) return;
  if (q.from > q.to) return badRange(res);
  const [top, all] = await Promise.all([
    query('SELECT * FROM dbo.TopRiders(@from, @to) ORDER BY rider_rank', [p('from', T.Date, q.from), p('to', T.Date, q.to)]),
    query('SELECT * FROM RiderPerformanceSummary ORDER BY completed_deliveries DESC, avg_rating DESC'),
  ]);
  res.json({ top, all });
}));

r.get('/market', wrap(async (_req, res) => {
  const [top, ratings] = await Promise.all([
    query('SELECT * FROM TopSellingProducts ORDER BY units_sold DESC, product_id'),
    query('SELECT * FROM BusinessRatingsSummary ORDER BY avg_rating DESC, ratings_count DESC'),
  ]);
  res.json({ top, ratings });
}));

// ---------- Orders (read-only: order progress is moved by riders and customers) ----------
r.get('/orders', wrap(async (req, res) => {
  const prof = await one('SELECT role, zone_id FROM dbo.h_AdminProfile(@aid)', me(req));
  const zone = prof?.role === 'Zone Admin' ? prof.zone_id : null;
  res.json(await query(`SELECT * FROM t_AllOrders WHERE (@z IS NULL OR zone_id = @z) ORDER BY order_date DESC, order_id DESC`,
    [p('z', T.Int, zone)]));
}));

r.get('/orders/:id', wrap(async (req, res) => {
  const prm = parse(idParam, req.params, res); if (!prm) return;
  const id = [p('oid', T.Int, prm.id)];
  const [order, suborders, items] = await Promise.all([
    one('SELECT * FROM t_AllOrders WHERE order_id = @oid', id),
    query('SELECT * FROM dbo.h_OrderSubOrders(@oid) ORDER BY suborder_id', id),
    query('SELECT * FROM dbo.t_OrderItems(@oid) ORDER BY business_id, product_name', id),
  ]);
  if (!order) return res.status(404).json({ ok: false, message: 'This order could not be found.' });
  res.json({ ...order, suborders, items });
}));

export default r;
