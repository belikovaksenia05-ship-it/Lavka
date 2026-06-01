import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth } from '../auth.js';

export const favoritesRouter = Router();

favoritesRouter.get('/', requireAuth, async (req, res) => {
  const { rows } = await query(
    `SELECT p.*, true AS is_favorite,
            COALESCE(c.name, p.category, '') AS category_name,
            COALESCE(c.image_url, '') AS category_image_url,
            COALESCE(u.first_name,'') AS owner_first_name,
            COALESCE(u.last_name,'')  AS owner_last_name,
            COALESCE(u.avatar,'')     AS owner_avatar
     FROM favorites f
     JOIN products p ON p.id = f.product_id
     LEFT JOIN categories c ON c.slug = p.category
     LEFT JOIN users u ON u.id = p.owner_id
     WHERE f.user_id = $1
     ORDER BY f.created_at DESC`,
    [req.vkUserId]
  );
  res.json(rows);
});

favoritesRouter.post('/:productId', requireAuth, async (req, res) => {
  const productId = Number(req.params.productId);
  if (!Number.isFinite(productId)) return res.status(400).json({ error: 'bad id' });

  await query(
    `INSERT INTO favorites (user_id, product_id)
     VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [req.vkUserId, productId]
  );
  res.json({ ok: true, is_favorite: true });
});

favoritesRouter.delete('/:productId', requireAuth, async (req, res) => {
  const productId = Number(req.params.productId);
  if (!Number.isFinite(productId)) return res.status(400).json({ error: 'bad id' });

  await query(
    `DELETE FROM favorites WHERE user_id = $1 AND product_id = $2`,
    [req.vkUserId, productId]
  );
  res.json({ ok: true, is_favorite: false });
});
