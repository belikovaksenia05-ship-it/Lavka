import { Router } from 'express';
import { query } from '../db.js';
import { requireAdmin } from '../auth.js';

export const groupsRouter = Router();

groupsRouter.get('/', async (req, res, next) => {
  try {
    const { kind } = req.query;
    const conditions = [];
    const params = [];

    if (kind === 'product' || kind === 'service') {
      params.push(kind);
      conditions.push(`(g.kind = $${params.length} OR g.kind = 'both')`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const { rows } = await query(
      `SELECT g.*,
              COUNT(DISTINCT c.slug) FILTER (WHERE c.status = 'approved')::int AS categories_count,
              COUNT(p.id) FILTER (WHERE p.status = 'approved')::int AS products_count
       FROM groups g
       LEFT JOIN categories c ON c.group_slug = g.slug
       LEFT JOIN products p ON p.category = c.slug
       ${where}
       GROUP BY g.slug
       ORDER BY g.sort_order ASC, g.name ASC`,
      params
    );

    res.json(rows);
  } catch (err) {
    next(err);
  }
});

groupsRouter.post('/', requireAdmin, async (req, res, next) => {
  try {
    const { slug, name, kind, image_url, sort_order } = req.body || {};
    const normalizedSlug = String(slug || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');

    if (!normalizedSlug) return res.status(400).json({ error: 'slug required' });
    if (!name || typeof name !== 'string') return res.status(400).json({ error: 'name required' });

    const safeKind = ['product', 'service', 'both'].includes(kind) ? kind : 'product';

    const { rows } = await query(
      `INSERT INTO groups (slug, name, kind, image_url, sort_order)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (slug) DO UPDATE SET
         name = EXCLUDED.name,
         kind = EXCLUDED.kind,
         image_url = EXCLUDED.image_url,
         sort_order = EXCLUDED.sort_order
       RETURNING *`,
      [normalizedSlug, name.trim(), safeKind, String(image_url || '').trim(), Number(sort_order) || 0]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

groupsRouter.put('/:slug', requireAdmin, async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').trim();
    const fields = ['name', 'kind', 'image_url', 'sort_order'];
    const set = [];
    const params = [];

    for (const field of fields) {
      if (req.body && field in req.body) {
        let value = req.body[field];
        if (field === 'kind' && !['product', 'service', 'both'].includes(value)) value = 'product';
        if (field === 'sort_order') value = Number(value) || 0;
        params.push(value);
        set.push(`${field} = $${params.length}`);
      }
    }

    if (!set.length) return res.json({ ok: true, unchanged: true });
    params.push(slug);

    const { rows } = await query(
      `UPDATE groups SET ${set.join(', ')} WHERE slug = $${params.length} RETURNING *`,
      params
    );

    if (!rows[0]) return res.status(404).json({ error: 'not found' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

groupsRouter.delete('/:slug', requireAdmin, async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').trim();
    await query(`UPDATE categories SET group_slug = NULL WHERE group_slug = $1`, [slug]);
    await query(`DELETE FROM groups WHERE slug = $1`, [slug]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
