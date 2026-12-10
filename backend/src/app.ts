import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env';
import { publicRouter } from './routes/public';
import { customerRouter } from './routes/customer';
import { adminRouter } from './routes/admin';
import { errorHandler, notFoundHandler } from './middleware/error';

const app = express();

// Di Vercel, request melewati proxy -> perlu agar rate limit membaca IP asli.
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      // Tanpa header Origin (curl, server-to-server) diizinkan; browser harus cocok dengan FRONTEND_URL.
      if (!origin || env.allowedOrigins.includes(origin.replace(/\/+$/, ''))) return callback(null, true);
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400,
  }),
);
app.use(express.json({ limit: '100kb' }));

app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 600,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Terlalu banyak permintaan, coba lagi nanti' } },
  }),
);

app.get('/', (_req, res) => {
  res.json({ data: { name: 'Warung Keluarga API', docs: 'Lihat README.md', health: '/api/health' } });
});

app.use('/api', publicRouter);
app.use('/api/admin', adminRouter);
app.use('/api', customerRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
