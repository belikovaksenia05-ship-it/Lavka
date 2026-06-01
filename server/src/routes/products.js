import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth } from '../auth.js';
import { sendOwnerMessage, sendUserMessage, notifyEnabled } from '../notify.js';

export const productsRouter = Router();

const PRODUCT_SELECT = `
  SELECT p.*,
         COALESCE(c.name, p.category, '') AS category_name,
         COALESCE(c.image_url, '') AS category_image_url,
         c.group_slug AS category_group,
         COALESCE(g.name, '') AS group_name,
         COALESCE(NULLIF(p.author_name, ''),
                  NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''),
                  'Продавец') AS seller_name,
         COALESCE(u.first_name, '') AS owner_first_name,
         COALESCE(u.last_name, '')  AS owner_last_name,
         COALESCE(u.avatar, '')     AS owner_avatar,
         COALESCE(r.avg_rating, 0)  AS rating_avg,
         COALESCE(r.cnt, 0)         AS rating_count
  FROM products p
  LEFT JOIN categories c ON c.slug = p.category
  LEFT JOIN groups g ON g.slug = c.group_slug
  LEFT JOIN users u ON u.id = p.owner_id
  LEFT JOIN (
    SELECT product_id, ROUND(AVG(rating)::numeric, 1) AS avg_rating, COUNT(*)::int AS cnt
    FROM reviews GROUP BY product_id
  ) r ON r.product_id = p.id
`;

productsRouter.get('/', async (req, res, next) => {
  try {
    const {
      kind,
      category,
      group,
      minPrice,
      maxPrice,
      sort,
      search,
      mine,
    } = req.query;

    const where = [];
    const params = [];

    const showMine = (mine === '1' || mine === 'true') && req.vkUserId;
    if (showMine) {
      params.push(req.vkUserId);
      where.push(`p.owner_id = $${params.length}`);
    } else {
      where.push(`p.status = 'approved'`);
    }

    if (kind === 'product' || kind === 'service') {
      params.push(kind);
      where.push(`p.kind = $${params.length}`);
    }
    if (category && typeof category === 'string') {
      params.push(category);
      where.push(`p.category = $${params.length}`);
    }
    if (group && typeof group === 'string') {
      params.push(group);
      where.push(`c.group_slug = $${params.length}`);
    }
    if (minPrice !== undefined && minPrice !== '' && !Number.isNaN(Number(minPrice))) {
      params.push(Number(minPrice));
      where.push(`p.price >= $${params.length}`);
    }
    if (maxPrice !== undefined && maxPrice !== '' && !Number.isNaN(Number(maxPrice))) {
      params.push(Number(maxPrice));
      where.push(`p.price <= $${params.length}`);
    }
    if (search && typeof search === 'string' && search.trim()) {
      params.push(`%${search.trim().toLowerCase()}%`);
      where.push(`(LOWER(p.title) LIKE $${params.length} OR LOWER(p.description) LIKE $${params.length})`);
    }

    let orderBy = 'p.created_at DESC';
    if (sort === 'price_asc') orderBy = 'p.price ASC, p.id DESC';
    else if (sort === 'price_desc') orderBy = 'p.price DESC, p.id DESC';

    const sql = `
      ${PRODUCT_SELECT}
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
        can_edit: Boolean(req.isAdmin || (req.vkUserId && Number(r.owner_id) === req.vkUserId)),
      }))
    );
  } catch (err) {
    next(err);
  }
});

productsRouter.get('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'bad id' });

    const { rows } = await query(
      `${PRODUCT_SELECT} WHERE p.id = $1`,
      [id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'not found' });

    const product = rows[0];
    const canEdit = Boolean(req.isAdmin || (req.vkUserId && Number(product.owner_id) === req.vkUserId));

    // Hide products that are not approved yet from everyone except the owner/admin.
    if (product.status !== 'approved' && !canEdit) {
      return res.status(404).json({ error: 'not found' });
    }

    let isFav = false;
    if (req.vkUserId) {
      const f = await query(
        `SELECT 1 FROM favorites WHERE user_id = $1 AND product_id = $2`,
        [req.vkUserId, id]
      );
      isFav = f.rowCount > 0;
    }

    res.json({ ...product, is_favorite: isFav, can_edit: canEdit });
  } catch (err) {
    next(err);
  }
});

productsRouter.post('/', requireAuth, async (req, res, next) => {
  try {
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

    const status = req.isAdmin ? 'approved' : 'pending';

    const userRow = await query(
      `SELECT TRIM(CONCAT(first_name, ' ', last_name)) AS name FROM users WHERE id = $1`,
      [req.vkUserId]
    );
    const authorName = (userRow.rows[0]?.name || '').trim();

    const { rows } = await query(
      `INSERT INTO products (owner_id, kind, category, title, description, price, photos, videos, contact_vk_id, status, author_name)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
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
        status,
        authorName,
      ]
    );

    const host = `${req.protocol}://${req.get('host')}`;
    const publicUrl = `${host}/listing/${rows[0].id}`;

    // Notify the owner about a new listing awaiting moderation.
    let notified = false;
    if (status === 'pending' && notifyEnabled()) {
      const msg = [
        '🆕 Новое объявление на модерацию',
        '',
        `«${rows[0].title}» — ${Number(rows[0].price).toLocaleString('ru-RU')} ₽`,
        authorName ? `Автор: ${authorName}` : '',
        `Превью: ${publicUrl}`,
        '',
        'Подтвердите публикацию: Профиль → Модерация.',
      ].filter(Boolean).join('\n');
      const result = await sendOwnerMessage(msg);
      notified = Boolean(result.ok);
    }

    res.status(201).json({
      ...rows[0],
      moderation_pending: status === 'pending',
      public_url: publicUrl,
      notified,
    });
  } catch (err) {
    next(err);
  }
});

// Called by the client right after the author allowed community messages,
// so they instantly receive a confirmation in their VK chat.
productsRouter.post('/:id/notify-author', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'bad id' });

    const { rows } = await query(
      `SELECT id, owner_id, title, price, status FROM products WHERE id = $1`,
      [id]
    );
    const product = rows[0];
    if (!product) return res.status(404).json({ error: 'not found' });
    if (Number(product.owner_id) !== req.vkUserId) {
      return res.status(403).json({ error: 'forbidden' });
    }
    if (!notifyEnabled()) return res.json({ ok: true, notified: false });

    const host = `${req.protocol}://${req.get('host')}`;
    const listingUrl = `${host}/listing/${product.id}`;
    const msg = product.status === 'approved'
      ? [
          '✅ Ваше объявление опубликовано!',
          '',
          `«${product.title}» — ${Number(product.price).toLocaleString('ru-RU')} ₽`,
          `Смотреть: ${listingUrl}`,
        ].join('\n')
      : [
          '🕒 Ваше объявление принято и отправлено на модерацию.',
          '',
          `«${product.title}» — ${Number(product.price).toLocaleString('ru-RU')} ₽`,
          'Мы пришлём сюда сообщение, как только модератор примет решение.',
        ].join('\n');

    const result = await sendUserMessage(req.vkUserId, msg);
    res.json({ ok: true, notified: Boolean(result.ok) });
  } catch (err) {
    next(err);
  }
});

productsRouter.put('/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'bad id' });

    const owned = await query(`SELECT owner_id FROM products WHERE id = $1`, [id]);
    if (!owned.rowCount) return res.status(404).json({ error: 'not found' });
    if (Number(owned.rows[0].owner_id) !== req.vkUserId && !req.isAdmin) {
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

    // Owner (admin) edits stay published. Edits by a regular user send the
    // listing back to moderation so changes are re-approved.
    const reModerated = !req.isAdmin;
    if (reModerated) {
      params.push('pending');
      set.push(`status = $${params.length}`);
    }

    params.push(id);

    const { rows } = await query(
      `UPDATE products SET ${set.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );
    const host = `${req.protocol}://${req.get('host')}`;
    res.json({
      ...rows[0],
      moderation_pending: reModerated,
      public_url: `${host}/listing/${rows[0].id}`,
    });
  } catch (err) {
    next(err);
  }
});

productsRouter.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const owned = await query(`SELECT owner_id FROM products WHERE id = $1`, [id]);
    if (!owned.rowCount) return res.status(404).json({ error: 'not found' });
    if (Number(owned.rows[0].owner_id) !== req.vkUserId && !req.isAdmin) {
      return res.status(403).json({ error: 'forbidden' });
    }
    await query(`DELETE FROM products WHERE id = $1`, [id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const STATUS_LABEL = {
  pending: 'На модерации',
  approved: 'Опубликовано',
  rejected: 'Отклонено',
};

// Public preview page for a single listing. Used so an author can send the
// owner a rich link in chat asking to approve the new listing.
export async function renderListingPage(req, res) {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).type('html').send('<!doctype html><meta charset="utf-8"><h1>Неверная ссылка</h1>');
    return;
  }

  const { rows } = await query(
    `SELECT p.*,
            COALESCE(c.name, p.category, '') AS category_name,
            COALESCE(g.name, '') AS group_name,
            COALESCE(NULLIF(p.author_name, ''),
                     NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''),
                     'Продавец') AS seller_name
     FROM products p
     LEFT JOIN categories c ON c.slug = p.category
     LEFT JOIN groups g ON g.slug = c.group_slug
     LEFT JOIN users u ON u.id = p.owner_id
     WHERE p.id = $1`,
    [id]
  );
  const item = rows[0];

  if (!item) {
    res.status(404).type('html').send(`<!doctype html>
      <meta charset="utf-8">
      <title>Объявление не найдено</title>
      <body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:640px;margin:40px auto;padding:0 16px;color:#111">
        <h1>Объявление не найдено</h1>
        <p>Проверьте правильность ссылки.</p>
      </body>`);
    return;
  }

  const host = `${req.protocol}://${req.get('host')}`;
  const pageUrl = `${host}/listing/${item.id}`;
  const created = new Date(item.created_at).toLocaleString('ru-RU');
  const price = Number(item.price).toLocaleString('ru-RU');
  const kindLabel = item.kind === 'service' ? 'Услуга' : 'Товар';
  const statusLabel = STATUS_LABEL[item.status] || item.status;

  const photoRaw = Array.isArray(item.photos) ? item.photos[0] || '' : '';
  const photoAbs = photoRaw
    ? (photoRaw.startsWith('http') ? photoRaw : `${host}${photoRaw}`)
    : '';

  const ogTitle = `${item.title} · ${price} ₽`;
  const ogDescription = `${kindLabel}${item.category_name ? ' · ' + item.category_name : ''}. Продавец: ${item.seller_name}. Статус: ${statusLabel}.`;

  res.type('html').send(`<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(ogTitle)} — VK Magazine</title>
<meta name="description" content="${escapeHtml(ogDescription)}">
<meta property="og:type" content="article">
<meta property="og:title" content="${escapeHtml(ogTitle)}">
<meta property="og:description" content="${escapeHtml(ogDescription)}">
<meta property="og:url" content="${escapeHtml(pageUrl)}">
<meta property="og:site_name" content="VK Magazine — объявление">
${photoAbs ? `<meta property="og:image" content="${escapeHtml(photoAbs)}">
<meta property="og:image:width" content="1024">
<meta property="og:image:height" content="1024">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(ogTitle)}">
<meta name="twitter:description" content="${escapeHtml(ogDescription)}">
${photoAbs ? `<meta name="twitter:image" content="${escapeHtml(photoAbs)}">` : ''}
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f7f8fa; margin:0; color:#111827 }
  .wrap { max-width: 640px; margin: 0 auto; padding: 24px 16px 80px }
  .card { background:#fff; border-radius:16px; padding:20px; box-shadow:0 1px 2px rgba(0,0,0,.05); margin-bottom:16px }
  h1 { margin:8px 0 4px; font-size:22px }
  .price { font-size:24px; font-weight:800; color:#0077ff; margin:8px 0 }
  .muted { color:#6b7280; font-size:14px }
  img.cover { width:100%; max-height:360px; object-fit:cover; border-radius:12px; background:#eef0f3 }
  .desc { white-space:pre-wrap; margin-top:12px; line-height:1.5 }
  .btn { display:inline-block; padding:12px 18px; border-radius:10px; background:#0077ff; color:#fff; text-decoration:none; font-weight:600 }
  .badge { display:inline-block; padding:4px 10px; border-radius:999px; background:#fff3e0; color:#e67700; font-size:12px; font-weight:600 }
</style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <div class="badge">${escapeHtml(statusLabel)}</div>
      ${photoAbs ? `<div style="margin-top:12px"><img class="cover" src="${escapeHtml(photoAbs)}" alt=""></div>` : ''}
      <h1>${escapeHtml(item.title)}</h1>
      <div class="price">${price} ₽</div>
      <div class="muted">${escapeHtml(kindLabel)}${item.category_name ? ' · ' + escapeHtml(item.category_name) : ''}${item.group_name ? ' · ' + escapeHtml(item.group_name) : ''}</div>
      ${item.description ? `<div class="desc">${escapeHtml(item.description)}</div>` : ''}
    </div>
    <div class="card">
      <div style="font-weight:600;margin-bottom:4px">Продавец</div>
      <div>${escapeHtml(item.seller_name)}</div>
      <div class="muted" style="margin-top:6px">Добавлено: ${escapeHtml(created)}</div>
    </div>
    <a class="btn" href="https://vk.me/kim_ksenya">Открыть чат с оператором</a>
  </div>
</body>
</html>`);
}
