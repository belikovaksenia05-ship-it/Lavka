import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth, requireAdmin } from '../auth.js';

export const productsRouter = Router();

productsRouter.get('/', async (req, res) => {
  const {
    kind,
    category,
    minPrice,
    maxPrice,
    sort,
    search,
  } = req.query;

  const where = [];
  const params = [];

  if (kind === 'product' || kind === 'service') {
    params.push(kind);
    where.push(`kind = $${params.length}`);
  }
  if (category && typeof category === 'string') {
    params.push(category);
    where.push(`category = $${params.length}`);
  }
  if (minPrice && !Number.isNaN(Number(minPrice))) {
    params.push(Number(minPrice));
    where.push(`price >= $${params.length}`);
  }
  if (maxPrice && !Number.isNaN(Number(maxPrice))) {
    params.push(Number(maxPrice));
    where.push(`price <= $${params.length}`);
  }
  if (search && typeof search === 'string' && search.trim()) {
    params.push(`%${search.trim().toLowerCase()}%`);
    where.push(`(LOWER(title) LIKE $${params.length} OR LOWER(description) LIKE $${params.length})`);
  }

  let orderBy = 'created_at DESC';
  if (sort === 'price_asc') orderBy = 'price ASC, id DESC';
  else if (sort === 'price_desc') orderBy = 'price DESC, id DESC';

  const sql = `
    SELECT p.*,
           COALESCE(u.first_name, '') AS owner_first_name,
           COALESCE(u.last_name, '')  AS owner_last_name,
           COALESCE(u.avatar, '')     AS owner_avatar
    FROM products p
    LEFT JOIN users u ON u.id = p.owner_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ${orderBy}
    LIMIT 200
  `;

  const { rows } = await query(sql, params);

  let favoriteSet = new Set();
  if (req.vkUserId) {
    const fav = await query(
      `SELECT product_id FROM favorites WHERE user_id = $1`,
      [req.vkUserId]
    );
    favoriteSet = new Set(fav.rows.map((r) => r.product_id));
  }

  res.json(
    rows.map((r) => ({
      ...r,
      is_favorite: favoriteSet.has(r.id),
    }))
  );
});

productsRouter.get('/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'bad id' });

  const { rows } = await query(
    `SELECT p.*,
            COALESCE(u.first_name, '') AS owner_first_name,
            COALESCE(u.last_name, '')  AS owner_last_name,
            COALESCE(u.avatar, '')     AS owner_avatar
     FROM products p
     LEFT JOIN users u ON u.id = p.owner_id
     WHERE p.id = $1`,
    [id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'not found' });

  let isFav = false;
  if (req.vkUserId) {
    const f = await query(
      `SELECT 1 FROM favorites WHERE user_id = $1 AND product_id = $2`,
      [req.vkUserId, id]
    );
    isFav = f.rowCount > 0;
  }

  res.json({ ...rows[0], is_favorite: isFav });
});

productsRouter.post('/', requireAuth, async (req, res) => {
  const {
    kind, category, title, description, price, photos, videos, contact_vk_id,
  } = req.body || {};

  if (!['product', 'service'].includes(kind)) {
    return res.status(400).json({ error: 'kind must be product|service' });
  }
  if (!title || typeof title !== 'string') {
    return res.status(400).json({ error: 'title required' });
  }
  const priceNum = Number(price);
  if (!Number.isFinite(priceNum) || priceNum < 0) {
    return res.status(400).json({ error: 'price must be non-negative number' });
  }

  const photosArr = Array.isArray(photos) ? photos.filter((p) => typeof p === 'string') : [];
  const videosArr = Array.isArray(videos) ? videos.filter((p) => typeof p === 'string') : [];

  const contact = Number(contact_vk_id) || req.vkUserId || null;

  const { rows } = await query(
    `INSERT INTO products (owner_id, kind, category, title, description, price, photos, videos, contact_vk_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING *`,
    [
      req.vkUserId,
      kind,
      category || null,
      title.trim(),
      (description || '').trim(),
      priceNum,
      photosArr,
      videosArr,
      contact,
    ]
  );

  res.status(201).json(rows[0]);
});

productsRouter.put('/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'bad id' });

  const owned = await query(`SELECT owner_id FROM products WHERE id = $1`, [id]);
  if (!owned.rowCount) return res.status(404).json({ error: 'not found' });
  if (owned.rows[0].owner_id !== req.vkUserId && !req.isAdmin) {
    return res.status(403).json({ error: 'forbidden' });
  }

  const fields = ['kind', 'category', 'title', 'description', 'price', 'photos', 'videos', 'contact_vk_id'];
  const set = [];
  const params = [];
  for (const f of fields) {
    if (req.body && f in req.body) {
      params.push(req.body[f]);
      set.push(`${f} = $${params.length}`);
    }
  }
  if (!set.length) return res.json({ ok: true, unchanged: true });
  params.push(id);

  const { rows } = await query(
    `UPDATE products SET ${set.join(', ')} WHERE id = $${params.length} RETURNING *`,
    params
  );
  res.json(rows[0]);
});

productsRouter.delete('/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const owned = await query(`SELECT owner_id FROM products WHERE id = $1`, [id]);
  if (!owned.rowCount) return res.status(404).json({ error: 'not found' });
  if (owned.rows[0].owner_id !== req.vkUserId && !req.isAdmin) {
    return res.status(403).json({ error: 'forbidden' });
  }
  await query(`DELETE FROM products WHERE id = $1`, [id]);
  res.json({ ok: true });
});
