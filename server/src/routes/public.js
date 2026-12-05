// Public routes: anyone can explore the city and read menus. Ordering needs a customer session.
import { Router } from 'express';
import { query, one, ping, p, T } from '../db.js';
import { wrap, parse, f, z } from '../http.js';

const r = Router();

// Liveness for the host's health checks: never touches SQL, so it does not keep the
// free Azure database awake (it pauses when idle and that saves the monthly allowance).
r.get('/live', (_req, res) => res.json({ ok: true }));

// Readiness: wakes and checks the database. The website calls this once on load.
r.get('/health', wrap(async (_req, res) => {
  const started = Date.now();
  const db = await ping();
  res.json({ ok: true, db, ms: Date.now() - started });
}));

r.get('/zones', wrap(async (_req, res) => {
  res.json(await query('SELECT zone_id, zone_name, delivery_fee FROM h_ZoneList ORDER BY zone_id'));
}));

// Everything the 3D city needs: one row per business building + the zones (districts).
r.get('/city', wrap(async (_req, res) => {
  const [businesses, zones, categories] = await Promise.all([
    query('SELECT * FROM t_CityBusinesses ORDER BY zone_id, business_id'),
    query('SELECT zone_id, zone_name, delivery_fee FROM h_ZoneList ORDER BY zone_id'),
    query('SELECT category, product_count FROM t_ProductCategories ORDER BY category'),
  ]);
  res.json({ businesses, zones, categories });
}));

r.get('/categories', wrap(async (_req, res) => {
  res.json(await query('SELECT category, product_count FROM t_ProductCategories ORDER BY category'));
}));

// The business page: details, open now, rating, phones, menu and reviews.
r.get('/businesses/:id', wrap(async (req, res) => {
  const prm = parse(z.object({ id: f.id }), req.params, res); if (!prm) return;
  const id = [p('id', T.Int, prm.id)];
  const details = await one('SELECT * FROM dbo.h_BusinessDetails(@id)', id);
  if (!details || details.status === 'Rejected') {
    return res.status(404).json({ ok: false, message: 'This business could not be found.' });
  }
  const [city, phones, available, menu, reviews] = await Promise.all([
    one('SELECT business_type, cuisine_type, food_category, pharmacy_type, zone_id, delivery_fee FROM t_CityBusinesses WHERE business_id = @id', id),
    query('SELECT phone FROM dbo.h_BusinessPhones(@id)', id),
    query('SELECT product_id FROM dbo.h_BusinessProducts(@id)', id),
    query('SELECT * FROM dbo.t_BusinessMenu(@id) ORDER BY category, product_name', id),
    query('SELECT * FROM dbo.t_BusinessReviews(@id)', id),
  ]);
  res.json({
    ...details,
    ...(city || {}),
    phones: phones.map((x) => x.phone),
    available_product_ids: available.map((x) => x.product_id),
    menu,
    reviews,
  });
}));

export default r;
