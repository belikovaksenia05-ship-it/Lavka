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

  favorites: () => fetch('/api/favorites', { headers: headers() }).then(handle),

  addFavorite: (id) =>
    fetch(`/api/favorites/${id}`, { method: 'POST', headers: headers() }).then(handle),

  removeFavorite: (id) =>
    fetch(`/api/favorites/${id}`, { method: 'DELETE', headers: headers() }).then(handle),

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
