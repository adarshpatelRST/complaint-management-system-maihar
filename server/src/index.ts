import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { pool } from './db/pool.js';
import { authRoutes } from './routes/authRoutes.js';
import { citizenRoutes } from './routes/citizenRoutes.js';
import { mediaRoutes } from './routes/mediaRoutes.js';
import { officerRoutes } from './routes/officerRoutes.js';
import { publicRoutes } from './routes/publicRoutes.js';

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: env.corsOrigins.includes('*') ? true : env.corsOrigins,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));

app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, service: 'maihar-nagar-palika-api', database: 'connected', mediaStorage: 'postgresql' });
  } catch {
    res.status(503).json({ ok: false, service: 'maihar-nagar-palika-api', database: 'unreachable' });
  }
});

app.use('/v1/auth', authRoutes);
app.use('/v1/public', publicRoutes);
app.use('/v1/media', mediaRoutes);
app.use('/v1/citizen', citizenRoutes);
app.use('/v1/officer', officerRoutes);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[API Unhandled Error]', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(env.port, () => {
  console.log(`Maihar Nagar Palika API listening on port ${env.port} (${env.nodeEnv})`);
});
