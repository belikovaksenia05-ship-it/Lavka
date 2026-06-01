import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth } from '../auth.js';

// Mounted at /api/products/:id/reviews (mergeParams to read :id)
export const reviewsRouter = Router({ mergeParams: true });

reviewsRouter.get('/', async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    if (!Number.isFinite(productId)) return res.status(400).json({ error: 'bad id' });

    const { rows } = await query(
      `SELECT id, product_id, user_vk_id, author_name, author_avatar, rating, text, created_at
       FROM reviews
       WHERE product_id = $1
       ORDER BY created_at DESC`,
      [productId]
    );

    const agg = await query(
      `SELECT ROUND(AVG(rating)::numeric, 1) AS avg, COUNT(*)::int AS cnt
       FROM reviews WHERE product_id = $1`,
      [productId]
    );

    res.json({
      items: rows,
      average: Number(agg.rows[0]?.avg || 0),
      count: agg.rows[0]?.cnt || 0,
    });
  } catch (err) {
    next(err);
  }
});

reviewsRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    if (!Number.isFinite(productId)) return res.status(400).json({ error: 'bad id' });

    const rating = Math.round(Number(req.body?.rating));
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'rating must be 1..5' });
    }
    const text = String(req.body?.text || '').trim().slice(0, 2000);

    const exists = await query(`SELECT 1 FROM products WHERE id = $1`, [productId]);
    if (!exists.rowCount) return res.status(404).json({ error: 'product not found' });

    const userRow = await query(
      `SELECT TRIM(CONCAT(first_name, ' ', last_name)) AS name, COALESCE(avatar,'') AS avatar
       FROM users WHERE id = $1`,
      [req.vkUserId]
    );
    const authorName = (userRow.rows[0]?.name || '').trim() || 'Покупатель';
    const authorAvatar = userRow.rows[0]?.avatar || '';

    const { rows } = await query(
      `INSERT INTO reviews (product_id, user_vk_id, author_name, author_avatar, rating, text)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING *`,
      [productId, req.vkUserId, authorName, authorAvatar, rating, text]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});
