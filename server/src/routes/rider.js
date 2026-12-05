// Rider component (PDF 3.4 e-g).
import { Router } from 'express';
import { exec, query, one, p, T } from '../db.js';
import { wrap, parse, f, z, requireRole } from '../http.js';
import { sendResult } from '../messages.js';

const r = Router();
r.use(requireRole('rider'));

const me = (req) => [p('rid', T.Int, req.user.id)];

r.get('/home', wrap(async (req, res) => {
  const [profile, deliveries] = await Promise.all([
    one('SELECT * FROM dbo.h_RiderProfile(@rid)', me(req)),
    query('SELECT * FROM dbo.My_Active_Deliveries(@rid) ORDER BY assigned_at, delivery_id', me(req)),
  ]);
  res.json({ profile, deliveries });
}));

r.post('/availability', wrap(async (req, res) => {
  const b = parse(z.object({ is_available: f.bool }), req.body, res); if (!b) return;
  const { rc } = await exec('Set_Rider_Availability', [p('rider_id', T.Int, req.user.id), p('is_available', T.Bit, b.is_available)]);
  sendResult(res, 'riderAvailability', rc);
}));

async function ownsDelivery(req, id) {
  const row = await one('SELECT dbo.t_DeliveryRider(@d) AS rid', [p('d', T.Int, id)]);
  return row?.rid === req.user.id;
}

for (const [path, proc, action] of [['picked-up', 'Mark_Picked_Up', 'pickedUp'], ['delivered', 'Mark_Delivered', 'delivered']]) {
  r.post(`/deliveries/:id/${path}`, wrap(async (req, res) => {
    const prm = parse(z.object({ id: f.id }), req.params, res); if (!prm) return;
    if (!(await ownsDelivery(req, prm.id))) {
      return res.status(403).json({ ok: false, code: -3, message: 'This delivery is assigned to another rider.' });
    }
    const { rc } = await exec(proc, [p('delivery_id', T.Int, prm.id)]);
    sendResult(res, action, rc);
  }));
}

r.get('/performance', wrap(async (req, res) => {
  const q = parse(z.object({ from: f.date, to: f.date }), req.query, res); if (!q) return;
  if (q.from > q.to) return res.status(400).json({ ok: false, code: -1, message: 'The start date must be before the end date.' });
  const range = [...me(req), p('from', T.Date, q.from), p('to', T.Date, q.to)];
  const [earnings, rating, history] = await Promise.all([
    one('SELECT * FROM dbo.My_Earnings(@rid, @from, @to)', range),
    one('SELECT * FROM dbo.My_Rating_Summary(@rid)', me(req)),
    query('SELECT * FROM dbo.My_Delivery_History(@rid, @from, @to) ORDER BY assigned_at DESC', range),
  ]);
  const timed = history.filter((h) => h.tracking_time != null);
  const avg_tracking_time = timed.length ? +(timed.reduce((s, h) => s + h.tracking_time, 0) / timed.length).toFixed(1) : null;
  res.json({ earnings, rating, history, avg_tracking_time });
}));

export default r;
