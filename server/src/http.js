// Shared HTTP helpers: session tokens, role checks, input validation, async error handling.
import jwt from 'jsonwebtoken';
import { z } from 'zod';

const SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET.length < 32) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set to a random string of at least 32 characters.');
  }
  console.warn('[deligo] JWT_SECRET is not set: using an insecure development secret.');
}
const KEY = SECRET || 'dev-only-insecure-secret-change-me-0123456789';
const TTL = '8h';

/** Sign a session token. It carries only the user id and role, never the password. */
export function signSession({ id, role, name }) {
  return jwt.sign({ sub: String(id), role, name }, KEY, { expiresIn: TTL, algorithm: 'HS256' });
}

function readSession(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return null;
  try {
    const s = jwt.verify(token, KEY, { algorithms: ['HS256'] });
    return { id: Number(s.sub), role: s.role, name: s.name };
  } catch {
    return null;
  }
}

/** Optional session: sets req.user when a valid token is sent. */
export function optionalAuth(req, _res, next) {
  req.user = readSession(req);
  next();
}

/** Require a signed-in user of one of the given roles. */
export function requireRole(...roles) {
  return (req, res, next) => {
    const user = readSession(req);
    if (!user) return res.status(401).json({ ok: false, message: 'Your session has ended. Please sign in again.' });
    if (!roles.includes(user.role)) {
      return res.status(403).json({ ok: false, message: 'This page is not available for your account type.' });
    }
    req.user = user;
    next();
  };
}

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Validate req.body / req.query / req.params with a zod schema; answers 400 with a clear message. */
export function parse(schema, data, res) {
  const r = schema.safeParse(data ?? {});
  if (r.success) return r.data;
  const issue = r.error.issues[0];
  const field = issue.path.join('.') || 'input';
  res.status(400).json({ ok: false, code: -1, field, message: issue.message || `Check the field "${field}".` });
  return null;
}

// ---- Reusable field rules (match the column sizes of the Milestone 2 schema) --------------
const emptyToNull = (v) => (v === '' || v === undefined ? null : v);
export const f = {
  id: z.coerce.number().int().positive(),
  optId: z.preprocess(emptyToNull, z.coerce.number().int().positive().nullable()),
  name30: (label) => z.string().trim().min(1, `Enter ${label}.`).max(30, `${label} can have at most 30 characters.`),
  optName30: z.preprocess(emptyToNull, z.string().trim().max(30).nullable()),
  username: z.string().trim().min(3, 'The username needs at least 3 characters.').max(30, 'The username can have at most 30 characters.')
    .regex(/^[A-Za-z0-9._-]+$/, 'Use only letters, digits, dots, dashes and underscores in the username.'),
  password: z.string().min(6, 'The password needs at least 6 characters.').max(30, 'The password can have at most 30 characters.'),
  loginPassword: z.string().min(1, 'Enter your password.').max(30, 'Wrong username or password.'),
  email: z.string().trim().email('Enter a valid e-mail address.').max(100),
  phone: z.string().trim().regex(/^\d{11}$/, 'The phone number must have exactly 11 digits.'),
  optPhone: z.preprocess(emptyToNull, z.string().trim().regex(/^\d{11}$/, 'The phone number must have exactly 11 digits.').nullable()),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date.'),
  optDate: z.preprocess(emptyToNull, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date.').nullable()),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a time as HH:MM.'),
  optTime: z.preprocess(emptyToNull, z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a time as HH:MM.').nullable()),
  money: z.coerce.number().min(0, 'The amount cannot be negative.').max(99999999),
  text: (max, label) => z.string().trim().min(1, `Enter ${label}.`).max(max, `${label} can have at most ${max} characters.`),
  optText: (max) => z.preprocess(emptyToNull, z.string().trim().max(max, `Use at most ${max} characters.`).nullable()),
  bool: z.preprocess((v) => (v === 'true' ? true : v === 'false' ? false : v), z.boolean()),
};
export { z };
