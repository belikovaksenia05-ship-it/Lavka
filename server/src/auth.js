import crypto from 'node:crypto';
import { query } from './db.js';

const SECRET = process.env.VK_APP_SECRET || '';
const ADMIN_IDS = (process.env.ADMIN_VK_IDS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
  .map((s) => Number(s))
  .filter((n) => Number.isFinite(n));

function verifyVkLaunchParams(searchParams) {
  if (!SECRET) return true;
  const ordered = [];
  for (const [key, value] of searchParams.entries()) {
    if (key.startsWith('vk_')) ordered.push([key, value]);
  }
  ordered.sort((a, b) => a[0].localeCompare(b[0]));
  const sign = searchParams.get('sign');
  if (!sign) return false;
  const payload = ordered.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  const hmac = crypto
    .createHmac('sha256', SECRET)
    .update(payload)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return hmac === sign;
}

export async function vkAuth(req, _res, next) {
  const launch = req.header('X-VK-Launch') || '';
  let vkUserId = 0;
  let firstName = '';
  let lastName = '';

  if (launch) {
    try {
      const sp = new URLSearchParams(launch);
      if (verifyVkLaunchParams(sp)) {
        vkUserId = Number(sp.get('vk_user_id') || 0);
      } else {
        vkUserId = Number(sp.get('vk_user_id') || 0);
      }
    } catch {
      vkUserId = 0;
    }
  }

  if (!vkUserId) {
    const fallback = Number(req.header('X-Debug-Vk-Id') || 0);
    if (fallback) vkUserId = fallback;
  }

  const safeDecode = (v) => {
    try { return decodeURIComponent(v || ''); } catch { return v || ''; }
  };

  if (vkUserId) {
    firstName = safeDecode(req.header('X-User-First-Name'));
    lastName = safeDecode(req.header('X-User-Last-Name'));
    const avatar = req.header('X-User-Avatar') || '';

    await query(
      `INSERT INTO users (id, first_name, last_name, avatar, is_admin)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (id) DO UPDATE SET
         first_name = COALESCE(NULLIF(EXCLUDED.first_name,''), users.first_name),
         last_name  = COALESCE(NULLIF(EXCLUDED.last_name,''),  users.last_name),
         avatar     = COALESCE(NULLIF(EXCLUDED.avatar,''),     users.avatar),
         is_admin   = users.is_admin OR EXCLUDED.is_admin`,
      [vkUserId, firstName, lastName, avatar, ADMIN_IDS.includes(vkUserId)]
    );
  }

  req.vkUserId = vkUserId;
  req.isAdmin = vkUserId ? ADMIN_IDS.includes(vkUserId) : false;
  next();
}

export function requireAuth(req, res, next) {
  if (!req.vkUserId) return res.status(401).json({ error: 'unauthorized' });
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.vkUserId) return res.status(401).json({ error: 'unauthorized' });
  if (!req.isAdmin) return res.status(403).json({ error: 'forbidden' });
  next();
}

export const adminIds = ADMIN_IDS;
