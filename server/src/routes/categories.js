import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth, requireAdmin } from '../auth.js';

export const categoriesRouter = Router();

categoriesRouter.get('/', async (req, res, next) => {
  try {
    const { kind, group } = req.query;
    const conditions = [];
    const params = [];

    // Public sees only approved categories; admin sees everything.
    if (!req.isAdmin) {
      conditions.push(`c.status = 'approved'`);
    }
    if (kind === 'product' || kind === 'service') {
      params.push(kind);
      conditions.push(`(c.kind = $${params.length} OR c.kind = 'both')`);
    }
    if (group && typeof group === 'string') {
      params.push(group);
      conditions.push(`c.group_slug = $${params.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const { rows } = await query(
      `SELECT c.*,
              COUNT(p.id) FILTER (WHERE p.status = 'approved')::int AS products_count
       FROM categories c
       LEFT JOIN products p ON p.category = c.slug
       ${where}
       GROUP BY c.slug
       ORDER BY c.sort_order ASC, c.name ASC`,
      params
    );

    res.json(rows);
  } catch (err) {
    next(err);
  }
});

categoriesRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const { slug, name, kind, description, image_url, sort_order, group_slug } = req.body || {};
    const normalizedSlug = String(slug || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');

    if (!normalizedSlug) return res.status(400).json({ error: 'slug required' });
    if (!name || typeof name !== 'string') return res.status(400).json({ error: 'name required' });

    const safeKind = ['product', 'service', 'both'].includes(kind) ? kind : 'product';
    const status = req.isAdmin ? 'approved' : 'pending';

    const { rows } = await query(
      `INSERT INTO categories (slug, name, kind, description, image_url, sort_order, group_slug, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (slug) DO UPDATE SET
         name = EXCLUDED.name,
         kind = EXCLUDED.kind,
         description = EXCLUDED.description,
         image_url = EXCLUDED.image_url,
         sort_order = EXCLUDED.sort_order,
         group_slug = EXCLUDED.group_slug
       RETURNING *`,
      [
        normalizedSlug,
        name.trim(),
        safeKind,
        String(description || '').trim(),
        String(image_url || '').trim(),
        Number(sort_order) || 0,
        group_slug ? String(group_slug).trim() : null,
        status,
        req.vkUserId || null,
      ]
    );

    res.status(201).json({ ...rows[0], moderation_pending: status === 'pending' });
  } catch (err) {
    next(err);
  }
});

categoriesRouter.put('/:slug', requireAdmin, async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').trim();
    const fields = ['name', 'kind', 'description', 'image_url', 'sort_order', 'group_slug', 'status'];
    const set = [];
    const params = [];

    for (const field of fields) {
      if (req.body && field in req.body) {
        let value = req.body[field];
        if (field === 'kind' && !['product', 'service', 'both'].includes(value)) value = 'product';
        if (field === 'status' && !['approved', 'pending', 'rejected'].includes(value)) value = 'approved';
        if (field === 'sort_order') value = Number(value) || 0;
        params.push(value);
        set.push(`${field} = $${params.length}`);
      }
    }

    if (!set.length) return res.json({ ok: true, unchanged: true });
    params.push(slug);

    const { rows } = await query(
      `UPDATE categories SET ${set.join(', ')} WHERE slug = $${params.length} RETURNING *`,
      params
    );

    if (!rows[0]) return res.status(404).json({ error: 'not found' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

categoriesRouter.delete('/:slug', requireAdmin, async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').trim();
    await query(`UPDATE products SET category = NULL WHERE category = $1`, [slug]);
    await query(`DELETE FROM categories WHERE slug = $1`, [slug]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
