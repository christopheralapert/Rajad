import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import compression from 'compression';
import { rateLimit } from 'express-rate-limit';
import cors from 'cors';
import morgan from 'morgan';
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { tracksRouter } from './routes/tracks.js';
import { maaametRouter } from './routes/maaamet.js';
import { uploadsRouter } from './routes/uploads.js';
import { reviewsRouter } from './routes/reviews.js';

export const app = express();

app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(compression());
if (process.env.NODE_ENV === 'production') app.use(morgan('combined'));
app.use(
  cors({
    origin: (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(',').map((s) => s.trim()),
    credentials: false,
  }),
);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

function limitRequests(limit: number, minutes: number) {
  return rateLimit({
    limit,
    windowMs: minutes * 60_000,
    message: { error: 'Too many requests' },
  });
}

app.use('/api', limitRequests(300, 1));
app.post('/api/reviews', limitRequests(5, 10));
app.post('/api/uploads', limitRequests(20, 10));
app.use('/api/uploads', uploadsRouter);

// JSON endpoints (reviews, etc.)
app.use(express.json({ limit: '100kb' }));

// Serve uploaded images
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.resolve(__dirname, '../uploads');
app.use('/uploads', express.static(uploadsDir, { maxAge: '7d', immutable: false }));

app.use('/api/tracks', tracksRouter);
app.use('/api/reviews', reviewsRouter);
app.use('/api/maaamet', maaametRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

function logField(value: unknown) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return undefined;
  if (/postgres(?:ql)?:\/\/|password\s*=/i.test(value) ||
      (process.env.DATABASE_URL && value.includes(process.env.DATABASE_URL))) {
    return '[redacted]';
  }
  return value;
}

const handleError: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err?.code === 'P0001' && req.method === 'POST' && req.path === '/api/reviews') {
    // Raised by the database trigger while reviews are locked in app_settings.
    res.status(403).json({ error: 'Reviews are temporarily disabled' });
  } else if (err?.status === 400) {
    res.status(400).json({ error: 'Bad request' });
  } else if (err?.status === 413) {
    res.status(413).json({ error: 'Payload too large' });
  } else {
    console.error('Internal server error', {
      method: req.method,
      path: req.path,
      name: logField(err?.name) ?? 'Error',
      code: logField(err?.code),
      message: logField(err?.message) ?? 'Unknown error',
    });
    res.status(500).json({ error: 'Internal server error' });
  }
};

app.use(handleError);
