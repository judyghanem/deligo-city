// Sign-in and registration. Sign-in calls the Milestone 2 login function of the chosen user
// type (4.3.d-g), then h_GetUserId. Registration calls Customer_/Partner_/Rider_Register.
import { Router } from 'express';
import { exec, one, p, T } from '../db.js';
import { wrap, parse, f, z, signSession, requireRole } from '../http.js';
import { sendResult } from '../messages.js';

const r = Router();

const LOGIN_FN = {
  customer: 'CustomerLoginValidation',
  partner: 'PartnerLoginValidation',
  rider: 'RiderLoginValidation',
  admin: 'AdminLoginValidation',
};

async function displayName(role, id) {
  const prm = [p('id', T.Int, id)];
  if (role === 'admin') return (await one('SELECT admin_name AS n FROM dbo.h_AdminProfile(@id)', prm))?.n;
  if (role === 'rider') return (await one('SELECT rider_name AS n FROM dbo.h_RiderProfile(@id)', prm))?.n;
  if (role === 'customer') return (await one('SELECT customer_name AS n FROM dbo.h_CustomerProfile(@id)', prm))?.n;
  return (await one("SELECT first_name + ' ' + last_name AS n FROM Users WHERE user_id = @id", prm))?.n;
}

r.post('/login', wrap(async (req, res) => {
  const body = parse(z.object({
    role: z.enum(['customer', 'partner', 'rider', 'admin'], { message: 'Choose how you want to sign in.' }),
    username: z.string().trim().min(1, 'Enter your username.').max(30, 'Wrong username or password.'),
    password: f.loginPassword,
  }), req.body, res);
  if (!body) return;

  const fn = LOGIN_FN[body.role];
  const row = await one(`SELECT dbo.${fn}(@u, @pw) AS ok`, [
    p('u', T.VarChar(30), body.username), p('pw', T.VarChar(30), body.password),
  ]);
  if (!row?.ok) {
    return res.status(401).json({ ok: false, code: 0, message: 'Wrong username or password.' });
  }
  const { id } = await one('SELECT dbo.h_GetUserId(@u) AS id', [p('u', T.VarChar(30), body.username)]);
  const name = (await displayName(body.role, id)) || body.username;
  const token = signSession({ id, role: body.role, name });
  res.json({ ok: true, token, user: { id, role: body.role, name, username: body.username } });
}));

const person = {
  first_name: f.name30('your first name'),
  middle_name: f.optName30,
  last_name: f.name30('your last name'),
  username: f.username,
  password: f.password,
  email: f.email,
  phone: f.phone,
  dob: f.optDate,
};
const personParams = (b) => [
  p('first_name', T.VarChar(30), b.first_name),
  p('middle_name', T.VarChar(30), b.middle_name),
  p('last_name', T.VarChar(30), b.last_name),
  p('username', T.VarChar(30), b.username),
  p('password', T.VarChar(30), b.password),
  p('email', T.VarChar(100), b.email),
  p('phone', T.Char(11), b.phone),
  p('dob', T.Date, b.dob),
];

r.post('/register/customer', wrap(async (req, res) => {
  const b = parse(z.object(person), req.body, res); if (!b) return;
  const { rc } = await exec('Customer_Register', personParams(b));
  sendResult(res, 'register', rc);
}));

r.post('/register/partner', wrap(async (req, res) => {
  const b = parse(z.object(person), req.body, res); if (!b) return;
  const { rc } = await exec('Partner_Register', personParams(b));
  sendResult(res, 'register', rc);
}));

r.post('/register/rider', wrap(async (req, res) => {
  const b = parse(z.object({
    ...person,
    vehicle_type: f.text(30, 'your vehicle type'),
    plate_no: f.text(15, 'your plate number'),
    license_no: f.text(20, 'your license number'),
    zone_id: f.id,
  }), req.body, res); if (!b) return;
  const { rc } = await exec('Rider_Register', [
    ...personParams(b),
    p('vehicle_type', T.VarChar(30), b.vehicle_type),
    p('plate_no', T.VarChar(15), b.plate_no),
    p('license_no', T.VarChar(20), b.license_no),
    p('zone_id', T.Int, b.zone_id),
  ]);
  sendResult(res, 'riderRegister', rc);
}));

r.get('/me', requireRole('customer', 'partner', 'rider', 'admin'), (req, res) => {
  res.json({ ok: true, user: req.user });
});

r.post('/password', requireRole('customer', 'partner', 'rider', 'admin'), wrap(async (req, res) => {
  const b = parse(z.object({
    old_password: f.loginPassword,
    new_password: f.password,
    new_password_repeat: z.string().max(30),
  }), req.body, res); if (!b) return;
  const { rc } = await exec('Change_Password', [
    p('user_id', T.Int, req.user.id),
    p('old_password', T.VarChar(30), b.old_password),
    p('new_password', T.VarChar(30), b.new_password),
    p('new_password_repeat', T.VarChar(30), b.new_password_repeat),
  ], [{ name: 'success', type: T.Bit }]);
  sendResult(res, 'changePassword', rc);
}));

export default r;
