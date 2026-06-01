import { Router } from 'express';
import { query } from '../db.js';
import { requireAdmin } from '../auth.js';
import { sendUserMessage, notifyEnabled } from '../notify.js';

export const moderationRouter = Router();

moderationRouter.use(requireAdmin);

moderationRouter.get('/', async (_req, res, next) => {
  try {
    const products = await query(
      `SELECT p.*,
              COALESCE(c.name, p.category, '') AS category_name,
              COALESCE(NULLIF(p.author_name, ''),
                       NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''),
                       'Продавец') AS seller_name
       FROM products p
       LEFT JOIN categories c ON c.slug = p.category
       LEFT JOIN users u ON u.id = p.owner_id
       WHERE p.status = 'pending'
       ORDER BY p.created_at ASC`
    );

    const categories = await query(
      `SELECT c.*, COALESCE(g.name, '') AS group_name
       FROM categories c
       LEFT JOIN groups g ON g.slug = c.group_slug
       WHERE c.status = 'pending'
       ORDER BY c.created_at ASC`
    );

    res.json({
      products: products.rows,
      categories: categories.rows,
      total: products.rowCount + categories.rowCount,
    });
  } catch (err) {
    next(err);
  }
});

moderationRouter.post('/products/:id/:action', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const action = req.params.action;
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'bad id' });
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ error: 'bad action' });
    }
    const status = action === 'approve' ? 'approved' : 'rejected';

    const { rows } = await query(
      `UPDATE products SET status = $1 WHERE id = $2 RETURNING *`,
      [status, id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'not found' });

    // Notify the author about the moderation result.
    let authorNotified = false;
    const product = rows[0];
    if (notifyEnabled() && product.owner_id) {
      const host = `${req.protocol}://${req.get('host')}`;
      const listingUrl = `${host}/listing/${product.id}`;
      const msg = action === 'approve'
        ? [
            '✅ Ваше объявление одобрено и опубликовано!',
            '',
            `«${product.title}» — ${Number(product.price).toLocaleString('ru-RU')} ₽`,
            `Смотреть: ${listingUrl}`,
          ].join('\n')
        : [
            '❌ Ваше объявление отклонено модератором.',
            '',
            `«${product.title}»`,
            'Вы можете отредактировать его и отправить повторно.',
          ].join('\n');
      const result = await sendUserMessage(product.owner_id, msg);
      authorNotified = Boolean(result.ok);
    }

    res.json({ ok: true, status, author_notified: authorNotified });
  } catch (err) {
    next(err);
  }
});

moderationRouter.post('/categories/:slug/:action', async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').trim();
    const action = req.params.action;
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ error: 'bad action' });
    }
    const status = action === 'approve' ? 'approved' : 'rejected';

    const { rows } = await query(
      `UPDATE categories SET status = $1 WHERE slug = $2 RETURNING *`,
      [status, slug]
    );
    if (!rows[0]) return res.status(404).json({ error: 'not found' });
    res.json({ ok: true, status });
  } catch (err) {
    next(err);
  }
});
