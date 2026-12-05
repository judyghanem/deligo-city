// Partner component (PDF 3.4 a-d).
import { Router } from 'express';
import { exec, query, one, p, T } from '../db.js';
import { wrap, parse, f, z, requireRole } from '../http.js';
import { sendResult } from '../messages.js';

const r = Router();
r.use(requireRole('partner'));

const me = (req) => [p('pid', T.Int, req.user.id)];
const myBusiness = (req) => one('SELECT * FROM dbo.h_MyBusiness(@pid)', me(req));

r.get('/home', wrap(async (req, res) => {
  const business = await myBusiness(req);
  const phones = business
    ? (await query('SELECT phone FROM dbo.h_BusinessPhones(@b)', [p('b', T.Int, business.business_id)])).map((x) => x.phone)
    : [];
  const rating = business
    ? await one('SELECT * FROM BusinessRatingsSummary WHERE business_id = @b', [p('b', T.Int, business.business_id)])
    : null;
  res.json({ business, phones, rating });
}));

r.post('/business', wrap(async (req, res) => {
  const b = parse(z.object({
    name: f.text(100, 'the business name'),
    description: f.optText(255),
    link_website: f.optText(255),
    zone_id: f.id,
    opening_hour: f.time,
    closing_hour: f.time,
    expected_delivery_time: z.coerce.number().int().min(1, 'The delivery time must be at least 1 minute.').max(600),
    phone: f.optPhone,
    business_type: z.enum(['Restaurant', 'Pharmacy'], { message: 'Choose Restaurant or Pharmacy.' }),
    cuisine_type: f.optText(50),
    food_category: f.optText(50),
    pharmacy_type: f.optText(50),
  }), req.body, res); if (!b) return;
  const { rc } = await exec('Register_Business', [
    p('partner_id', T.Int, req.user.id), p('name', T.VarChar(100), b.name), p('description', T.VarChar(255), b.description),
    p('link_website', T.VarChar(255), b.link_website), p('zone_id', T.Int, b.zone_id),
    p('opening_hour', T.Time, b.opening_hour), p('closing_hour', T.Time, b.closing_hour),
    p('expected_delivery_time', T.Int, b.expected_delivery_time), p('phone', T.Char(11), b.phone),
    p('business_type', T.VarChar(20), b.business_type),
    p('cuisine_type', T.VarChar(50), b.business_type === 'Restaurant' ? b.cuisine_type : null),
    p('food_category', T.VarChar(50), b.business_type === 'Restaurant' ? b.food_category : null),
    p('pharmacy_type', T.VarChar(50), b.business_type === 'Pharmacy' ? b.pharmacy_type : null),
  ]);
  sendResult(res, 'registerBusiness', rc);
}));

r.put('/business', wrap(async (req, res) => {
  const b = parse(z.object({
    opening_hour: f.optTime, closing_hour: f.optTime, phone: f.optPhone, link_website: f.optText(255),
  }), req.body, res); if (!b) return;
  const biz = await myBusiness(req);
  if (!biz) return res.status(422).json({ ok: false, code: -1, message: 'Register your business first.' });
  const { rc } = await exec('Update_Business_Info', [
    p('business_id', T.Int, biz.business_id), p('opening_hour', T.Time, b.opening_hour), p('closing_hour', T.Time, b.closing_hour),
    p('phone', T.Char(11), b.phone), p('link_website', T.VarChar(255), b.link_website),
  ]);
  sendResult(res, 'updateBusiness', rc);
}));

// ---------- Products ----------
r.get('/products', wrap(async (req, res) => {
  res.json(await query('SELECT * FROM dbo.h_MyProducts(@pid) ORDER BY category, product_name', me(req)));
}));

const productBody = z.object({
  name: f.text(100, 'the product name'),
  description: f.optText(255),
  category: f.text(50, 'the category'),
  price: z.coerce.number().gt(0, 'The price must be above 0.').max(99999999),
  is_available: f.bool,
});

async function ownsProduct(req, productId) {
  const row = await one('SELECT dbo.t_ProductPartner(@id) AS pid', [p('id', T.Int, productId)]);
  return row?.pid === req.user.id;
}
const notYours = (res) => res.status(403).json({ ok: false, code: -3, message: 'This product belongs to another business.' });

async function upsert(req, res, productId) {
  const b = parse(productBody, req.body, res); if (!b) return;
  const biz = await myBusiness(req);
  if (!biz) return res.status(422).json({ ok: false, code: -1, message: 'Register your business first.' });
  const { rc } = await exec('Upsert_Product', [
    p('business_id', T.Int, biz.business_id), p('product_id', T.Int, productId), p('name', T.VarChar(100), b.name),
    p('description', T.VarChar(255), b.description), p('category', T.VarChar(50), b.category),
    p('price', T.Money, b.price), p('is_available', T.Bit, b.is_available),
  ]);
  sendResult(res, 'upsertProduct', rc);
}

r.post('/products', wrap(async (req, res) => upsert(req, res, null)));

r.put('/products/:id', wrap(async (req, res) => {
  const prm = parse(z.object({ id: f.id }), req.params, res); if (!prm) return;
  if (!(await ownsProduct(req, prm.id))) return notYours(res);
  return upsert(req, res, prm.id);
}));

r.post('/products/:id/availability', wrap(async (req, res) => {
  const prm = parse(z.object({ id: f.id }), req.params, res); if (!prm) return;
  const b = parse(z.object({ is_available: f.bool }), req.body, res); if (!b) return;
  if (!(await ownsProduct(req, prm.id))) return notYours(res);
  const { rc } = await exec('Toggle_Product_Status', [p('product_id', T.Int, prm.id), p('is_available', T.Bit, b.is_available)]);
  sendResult(res, 'toggleProduct', rc);
}));

r.post('/products/:id/discount', wrap(async (req, res) => {
  const prm = parse(z.object({ id: f.id }), req.params, res); if (!prm) return;
  const b = parse(z.object({ discount_amount: f.money }), req.body, res); if (!b) return;
  if (!(await ownsProduct(req, prm.id))) return notYours(res);
  const { rc } = await exec('Set_Product_Promotion', [p('product_id', T.Int, prm.id), p('discount_amount', T.Money, b.discount_amount)]);
  sendResult(res, 'promotion', rc);
}));

// ---------- Performance ----------
r.get('/performance', wrap(async (req, res) => {
  const q = parse(z.object({ from: f.date, to: f.date }), req.query, res); if (!q) return;
  if (q.from > q.to) return res.status(400).json({ ok: false, code: -1, message: 'The start date must be before the end date.' });
  const biz = await myBusiness(req);
  if (!biz) return res.json({ sales: [], feedback: null, reviews: [] });
  const bid = [p('b', T.Int, biz.business_id)];
  const [sales, feedback, reviews] = await Promise.all([
    query('SELECT * FROM dbo.BusinessSalesReport(@b, @from, @to) ORDER BY revenue_per_product DESC', [
      ...bid, p('from', T.Date, q.from), p('to', T.Date, q.to)]),
    one('SELECT * FROM dbo.BusinessFeedbackOverview(@b)', bid),
    query('SELECT * FROM dbo.t_BusinessReviews(@b)', bid),
  ]);
  res.json({ sales, feedback, reviews });
}));

export default r;
