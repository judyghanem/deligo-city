// DeliGo API entry point.
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import rateLimit from 'express-rate-limit';

import publicRoutes from './routes/public.js';
import authRoutes from './routes/auth.js';
import customerRoutes from './routes/customer.js';
import partnerRoutes from './routes/partner.js';
import riderRoutes from './routes/rider.js';
import adminRoutes from './routes/admin.js';

const app = express();
app.set('trust proxy', 1); // Render sits behind a proxy (needed for rate limiting by client IP)
app.disable('x-powered-by');

// Only the DeliGo website may call this API from a browser.
const allowed = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);

app.use(helmet());
app.use(cors({
  origin(origin, cb) {
    if (!origin || allowed.includes(origin)) return cb(null, true);
    return cb(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 86400,
}));
app.use(compression());
app.use(express.json({ limit: '32kb' }));

app.use('/api/', rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));
app.use(['/api/auth/login', '/api/auth/register'], rateLimit({
  windowMs: 15 * 60_000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { ok: false, message: 'Too many attempts. Wait a few minutes and try again.' },
}));

app.get('/', (_req, res) => res.json({ name: 'DeliGo API', ok: true }));
app.use('/api', publicRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/customer', customerRoutes);
app.use('/api/partner', partnerRoutes);
app.use('/api/rider', riderRoutes);
app.use('/api/admin', adminRoutes);

app.use((_req, res) => res.status(404).json({ ok: false, message: 'Not found.' }));

// Never show a raw SQL error to the user: log it and answer with a plain message.
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error('[deligo]', err.code || '', err.number || '', err.message);
  const waking = ['ESOCKET', 'ETIMEOUT', 'ECONNCLOSED'].includes(err.code) || err.number === 40613;
  res.status(waking ? 503 : 500).json({
    ok: false,
    message: waking
      ? 'The city is waking up. Please try again in a few seconds.'
      : 'Something went wrong on our side. Please try again.',
  });
});

const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`[deligo] API listening on :${port} (CORS: ${allowed.join(', ')})`));
