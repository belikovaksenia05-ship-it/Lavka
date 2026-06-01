import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { initSchema } from './db.js';
import { vkAuth, adminIds } from './auth.js';
import { productsRouter, renderListingPage } from './routes/products.js';
import { categoriesRouter } from './routes/categories.js';
import { favoritesRouter } from './routes/favorites.js';
import { uploadsRouter, UPLOAD_DIR } from './routes/uploads.js';
import { ordersRouter, renderOrderPage } from './routes/orders.js';
import { groupsRouter } from './routes/groups.js';
import { reviewsRouter } from './routes/reviews.js';
import { moderationRouter } from './routes/moderation.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const CLIENT_DIST = path.join(ROOT, 'client', 'dist');

const app = express();
app.set('trust proxy', true);
app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

app.use('/api', vkAuth);

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.get('/api/me', (req, res) => {
  res.json({
    vk_user_id: req.vkUserId,
    is_admin: req.isAdmin,
    admin_ids: adminIds,
    group_id: Number(process.env.VK_GROUP_ID) || null,
  });
});

app.use('/api/products/:id/reviews', reviewsRouter);
app.use('/api/products', productsRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/groups', groupsRouter);
app.use('/api/favorites', favoritesRouter);
app.use('/api/uploads', uploadsRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/moderation', moderationRouter);

app.get('/orders/:id', renderOrderPage);
app.get('/listing/:id', renderListingPage);

if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST, { maxAge: '1h' }));
  app.get(/^\/(?!api|uploads|orders\/|listing\/).*/, (_req, res) => {
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.type('text/plain').send(
      'VK Magazine API is running. Client build not found. Run: npm run build'
    );
  });
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'internal error' });
});

const PORT = Number(process.env.PORT || 3000);

(async () => {
  try {
    if (process.env.DATABASE_URL) {
      await initSchema();
      console.log('[db] schema ready');
    } else {
      console.warn('[db] DATABASE_URL is missing; running without DB');
    }
  } catch (e) {
    console.error('[db] init failed', e);
  }
  app.listen(PORT, () => {
    console.log(`vk-magazine server listening on :${PORT}`);
  });
})();
