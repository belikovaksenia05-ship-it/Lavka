import { Router } from 'express';
import { query } from '../db.js';
import { sendOwnerMessage, notifyEnabled } from '../notify.js';

export const ordersRouter = Router();

function buildOrderMessage(order, fullItems, customer, publicUrl) {
  const lines = fullItems.map(
    (it, i) => `${i + 1}) ${it.title} — ${it.qty} × ${Number(it.price).toLocaleString('ru-RU')} ₽`
  );
  return [
    `🛒 Новый заказ № ${order.id}`,
    '',
    ...lines,
    '',
    `Итого: ${Number(order.total).toLocaleString('ru-RU')} ₽`,
    customer.name ? `Покупатель: ${customer.name}` : '',
    customer.vk ? `VK: https://vk.com/${customer.vk}` : '',
    customer.note ? `Комментарий: ${customer.note}` : '',
    `Детали заказа: ${publicUrl}`,
  ].filter(Boolean).join('\n');
}

function genOrderId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

function normalizeItems(rawItems) {
  if (!Array.isArray(rawItems)) return [];
  return rawItems
    .map((it) => {
      const productId = Number(it?.product_id);
      const qty = Math.max(1, Math.min(99, Number(it?.qty) || 1));
      if (!Number.isFinite(productId) || productId <= 0) return null;
      return { product_id: productId, qty };
    })
    .filter(Boolean);
}

ordersRouter.post('/', async (req, res, next) => {
  try {
    const items = normalizeItems(req.body?.items);
    if (!items.length) return res.status(400).json({ error: 'items required' });

    const ids = items.map((i) => i.product_id);
    const { rows: products } = await query(
      `SELECT p.id, p.title, p.price, p.kind, p.photos,
              COALESCE(c.name, p.category, '') AS category_name
       FROM products p
       LEFT JOIN categories c ON c.slug = p.category
       WHERE p.id = ANY($1::int[])`,
      [ids]
    );

    const byId = new Map(products.map((p) => [p.id, p]));
    const fullItems = [];
    let total = 0;

    for (const it of items) {
      const p = byId.get(it.product_id);
      if (!p) continue;
      const lineTotal = Number(p.price) * it.qty;
      total += lineTotal;
      fullItems.push({
        product_id: p.id,
        title: p.title,
        category_name: p.category_name,
        kind: p.kind,
        photo: Array.isArray(p.photos) ? p.photos[0] || '' : '',
        price: Number(p.price),
        qty: it.qty,
        line_total: lineTotal,
      });
    }

    if (!fullItems.length) {
      return res.status(400).json({ error: 'no valid products in order' });
    }

    let orderId = genOrderId();
    for (let i = 0; i < 5; i++) {
      const existing = await query('SELECT 1 FROM orders WHERE id = $1', [orderId]);
      if (!existing.rowCount) break;
      orderId = genOrderId();
    }

    const customerName = String(req.body?.customer_name || '').trim().slice(0, 200);
    const customerVk = String(req.body?.customer_vk || '').trim().slice(0, 200);
    const contactNote = String(req.body?.contact_note || '').trim().slice(0, 1000);

    await query(
      `INSERT INTO orders (id, user_vk_id, customer_name, customer_vk, contact_note, items, total, status)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,'new')`,
      [
        orderId,
        req.vkUserId || null,
        customerName,
        customerVk,
        contactNote,
        JSON.stringify(fullItems),
        total,
      ]
    );

    const host = `${req.protocol}://${req.get('host')}`;
    const publicUrl = `${host}/orders/${orderId}`;

    // Auto-deliver the order to the shop owner via the VK community bot.
    let notified = false;
    if (notifyEnabled()) {
      const message = buildOrderMessage(
        { id: orderId, total },
        fullItems,
        { name: customerName, vk: customerVk, note: contactNote },
        publicUrl
      );
      const result = await sendOwnerMessage(message);
      notified = Boolean(result.ok);
    }

    res.status(201).json({
      id: orderId,
      total,
      items: fullItems,
      public_url: publicUrl,
      status: 'new',
      notified,
    });
  } catch (err) {
    next(err);
  }
});

ordersRouter.get('/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id || '').trim().toUpperCase();
    if (!id) return res.status(400).json({ error: 'bad id' });

    const { rows } = await query(
      `SELECT id, user_vk_id, customer_name, customer_vk, contact_note,
              items, total, status, created_at
       FROM orders WHERE id = $1`,
      [id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'not found' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

function pluralizeRu(n, forms) {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last === 1) return forms[0];
  if (last >= 2 && last <= 4) return forms[1];
  return forms[2];
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function renderOrderPage(req, res) {
  const id = String(req.params.id || '').trim().toUpperCase();
  const { rows } = await query(
    `SELECT id, user_vk_id, customer_name, customer_vk, contact_note,
            items, total, status, created_at
     FROM orders WHERE id = $1`,
    [id]
  );
  const order = rows[0];

  if (!order) {
    res.status(404).type('html').send(`<!doctype html>
      <meta charset="utf-8">
      <title>Заказ не найден</title>
      <body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:640px;margin:40px auto;padding:0 16px;color:#111">
        <h1>Заказ не найден</h1>
        <p>Проверьте правильность ссылки.</p>
      </body>`);
    return;
  }

  const items = Array.isArray(order.items) ? order.items : [];
  const created = new Date(order.created_at).toLocaleString('ru-RU');
  const total = Number(order.total).toLocaleString('ru-RU');
  const itemsCount = items.reduce((s, it) => s + Number(it.qty || 0), 0);

  const host = `${req.protocol}://${req.get('host')}`;
  const pageUrl = `${host}/orders/${encodeURIComponent(order.id)}`;
  const firstPhotoRaw = items.find((it) => it.photo)?.photo || '';
  const firstPhotoAbs = firstPhotoRaw
    ? (firstPhotoRaw.startsWith('http') ? firstPhotoRaw : `${host}${firstPhotoRaw}`)
    : '';

  const ogTitle = `Заказ № ${order.id} · ${total} ₽`;
  const ogDescItems = items
    .slice(0, 4)
    .map((it) => `${it.title} × ${it.qty}`)
    .join(', ');
  const ogDescription = `${itemsCount} ${pluralizeRu(itemsCount, ['товар', 'товара', 'товаров'])} на ${total} ₽${ogDescItems ? '. ' + ogDescItems : ''}${order.customer_name ? `. Покупатель: ${order.customer_name}` : ''}.`;

  const itemsHtml = items.map((it) => `
    <tr>
      <td style="padding:12px 0;vertical-align:top;width:64px">
        ${it.photo ? `<img src="${escapeHtml(it.photo)}" alt="" style="width:56px;height:56px;border-radius:8px;object-fit:cover;background:#f0f0f0">` : ''}
      </td>
      <td style="padding:12px;vertical-align:top">
        <div style="font-weight:600">${escapeHtml(it.title)}</div>
        <div style="color:#6b7280;font-size:13px">
          ${escapeHtml(it.category_name || '')}${it.kind === 'service' ? ' · услуга' : ''}
        </div>
      </td>
      <td style="padding:12px;text-align:right;white-space:nowrap;vertical-align:top">
        ${Number(it.price).toLocaleString('ru-RU')} ₽ × ${it.qty}
      </td>
      <td style="padding:12px;text-align:right;font-weight:600;white-space:nowrap;vertical-align:top">
        ${Number(it.line_total).toLocaleString('ru-RU')} ₽
      </td>
    </tr>
  `).join('');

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
<meta property="og:site_name" content="VK Magazine — заказ">
${firstPhotoAbs ? `<meta property="og:image" content="${escapeHtml(firstPhotoAbs)}">
<meta property="og:image:width" content="1024">
<meta property="og:image:height" content="1024">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(ogTitle)}">
<meta name="twitter:description" content="${escapeHtml(ogDescription)}">
${firstPhotoAbs ? `<meta name="twitter:image" content="${escapeHtml(firstPhotoAbs)}">` : ''}
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f7f8fa; margin:0; color:#111827 }
  .wrap { max-width: 720px; margin: 0 auto; padding: 24px 16px 80px }
  .card { background:#fff; border-radius:16px; padding:20px; box-shadow:0 1px 2px rgba(0,0,0,.05); margin-bottom:16px }
  h1 { margin:0 0 4px; font-size:22px }
  .muted { color:#6b7280; font-size:14px }
  table { width:100%; border-collapse:collapse }
  tr + tr td { border-top:1px solid #eef0f3 }
  .total { font-size:20px; font-weight:700; text-align:right; margin-top:12px }
  .btn { display:inline-block; padding:12px 18px; border-radius:10px; background:#0077ff; color:#fff; text-decoration:none; font-weight:600 }
  .badge { display:inline-block; padding:4px 10px; border-radius:999px; background:#e7f3ff; color:#0077ff; font-size:12px; font-weight:600; text-transform:uppercase; letter-spacing:.5px }
</style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <div class="badge">Заказ ${escapeHtml(order.status)}</div>
      <h1>Заказ № ${escapeHtml(order.id)}</h1>
      <div class="muted">Оформлен: ${escapeHtml(created)}</div>
    </div>

    <div class="card">
      <div style="font-weight:600;margin-bottom:8px">Покупатель</div>
      <div>${escapeHtml(order.customer_name || '—')}</div>
      ${order.customer_vk ? `<div class="muted">VK: ${escapeHtml(order.customer_vk)}</div>` : ''}
      ${order.contact_note ? `<div class="muted" style="margin-top:8px;white-space:pre-wrap">${escapeHtml(order.contact_note)}</div>` : ''}
    </div>

    <div class="card">
      <div style="font-weight:600;margin-bottom:8px">Состав заказа</div>
      <table>${itemsHtml}</table>
      <div class="total">Итого: ${total} ₽</div>
    </div>

    <a class="btn" href="https://vk.me/kim_ksenya">Открыть чат с оператором</a>
  </div>
</body>
</html>`);
}
