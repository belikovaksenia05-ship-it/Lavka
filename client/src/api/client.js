let _launchParams = '';
let _user = null;

export function setLaunchParams(params) {
  _launchParams = params || '';
}
export function setUser(user) {
  _user = user || null;
}

function headers(extra = {}) {
  const h = { 'Content-Type': 'application/json', ...extra };
  if (_launchParams) h['X-VK-Launch'] = _launchParams;
  if (_user) {
    if (_user.first_name) h['X-User-First-Name'] = encodeURIComponent(_user.first_name);
    if (_user.last_name) h['X-User-Last-Name'] = encodeURIComponent(_user.last_name);
    if (_user.photo_200) h['X-User-Avatar'] = _user.photo_200;
    if (_user.id && !_launchParams) h['X-Debug-Vk-Id'] = String(_user.id);
  }
  return h;
}

async function handle(res) {
  if (!res.ok) {
    const t = await res.text();
    throw new Error(t || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  me: () => fetch('/api/me', { headers: headers() }).then(handle),

  categories: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    return fetch('/api/categories?' + qs.toString(), { headers: headers() }).then(handle);
  },

  groups: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    return fetch('/api/groups?' + qs.toString(), { headers: headers() }).then(handle);
  },

  saveGroup: (body) =>
    fetch('/api/groups', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
    }).then(handle),

  updateGroup: (slug, body) =>
    fetch(`/api/groups/${slug}`, {
      method: 'PUT',
      headers: headers(),
      body: JSON.stringify(body),
    }).then(handle),

  removeGroup: (slug) =>
    fetch(`/api/groups/${slug}`, { method: 'DELETE', headers: headers() }).then(handle),

  saveCategory: (body) =>
    fetch('/api/categories', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
    }).then(handle),

  updateCategory: (slug, body) =>
    fetch(`/api/categories/${slug}`, {
      method: 'PUT',
      headers: headers(),
      body: JSON.stringify(body),
    }).then(handle),

  removeCategory: (slug) =>
    fetch(`/api/categories/${slug}`, { method: 'DELETE', headers: headers() }).then(handle),

  list: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    return fetch('/api/products?' + qs.toString(), { headers: headers() }).then(handle);
  },

  get: (id) => fetch(`/api/products/${id}`, { headers: headers() }).then(handle),

  create: (body) =>
    fetch('/api/products', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
    }).then(handle),

  update: (id, body) =>
    fetch(`/api/products/${id}`, {
      method: 'PUT',
      headers: headers(),
      body: JSON.stringify(body),
    }).then(handle),

  remove: (id) =>
    fetch(`/api/products/${id}`, { method: 'DELETE', headers: headers() }).then(handle),

  notifyAuthor: (id) =>
    fetch(`/api/products/${id}/notify-author`, { method: 'POST', headers: headers() }).then(handle),

  favorites: () => fetch('/api/favorites', { headers: headers() }).then(handle),

  addFavorite: (id) =>
    fetch(`/api/favorites/${id}`, { method: 'POST', headers: headers() }).then(handle),

  removeFavorite: (id) =>
    fetch(`/api/favorites/${id}`, { method: 'DELETE', headers: headers() }).then(handle),

  createOrder: (body) =>
    fetch('/api/orders', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
    }).then(handle),

  getOrder: (id) => fetch(`/api/orders/${id}`, { headers: headers() }).then(handle),

  reviews: (productId) =>
    fetch(`/api/products/${productId}/reviews`, { headers: headers() }).then(handle),

  addReview: (productId, body) =>
    fetch(`/api/products/${productId}/reviews`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
    }).then(handle),

  moderationQueue: () => fetch('/api/moderation', { headers: headers() }).then(handle),

  moderateProduct: (id, action) =>
    fetch(`/api/moderation/products/${id}/${action}`, {
      method: 'POST',
      headers: headers(),
    }).then(handle),

  moderateCategory: (slug, action) =>
    fetch(`/api/moderation/categories/${slug}/${action}`, {
      method: 'POST',
      headers: headers(),
    }).then(handle),

  upload: async (files) => {
    const fd = new FormData();
    [...files].forEach((f) => fd.append('files', f));
    const h = {};
    if (_launchParams) h['X-VK-Launch'] = _launchParams;
    if (_user?.id && !_launchParams) h['X-Debug-Vk-Id'] = String(_user.id);
    const res = await fetch('/api/uploads', { method: 'POST', headers: h, body: fd });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },
};
