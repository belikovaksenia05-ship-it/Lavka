import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'vk_magazine_cart_v1';
const listeners = new Set();

function read() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((it) => it && Number.isFinite(Number(it.product_id)))
      .map((it) => ({
        product_id: Number(it.product_id),
        title: String(it.title || ''),
        price: Number(it.price) || 0,
        photo: String(it.photo || ''),
        category_name: String(it.category_name || ''),
        kind: it.kind === 'service' ? 'service' : 'product',
        qty: Math.max(1, Math.min(99, Number(it.qty) || 1)),
      }));
  } catch {
    return [];
  }
}

function write(items) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignored
  }
  for (const l of listeners) l(items);
}

export function addToCart(product, qty = 1) {
  const items = read();
  const idx = items.findIndex((it) => it.product_id === product.id);
  const photo = Array.isArray(product.photos) ? product.photos[0] || '' : '';
  if (idx >= 0) {
    items[idx].qty = Math.min(99, items[idx].qty + qty);
  } else {
    items.push({
      product_id: product.id,
      title: product.title,
      price: Number(product.price) || 0,
      photo,
      category_name: product.category_name || '',
      kind: product.kind || 'product',
      qty: Math.max(1, qty),
    });
  }
  write(items);
  return items;
}

export function setQty(productId, qty) {
  const items = read().map((it) =>
    it.product_id === productId ? { ...it, qty: Math.max(1, Math.min(99, qty)) } : it
  );
  write(items);
  return items;
}

export function removeFromCart(productId) {
  const items = read().filter((it) => it.product_id !== productId);
  write(items);
  return items;
}

export function clearCart() {
  write([]);
  return [];
}

export function getCart() {
  return read();
}

export function getCartTotal(items = read()) {
  return items.reduce((sum, it) => sum + it.price * it.qty, 0);
}

export function getCartCount(items = read()) {
  return items.reduce((sum, it) => sum + it.qty, 0);
}

export function useCart() {
  const [items, setItems] = useState(read);

  useEffect(() => {
    const handler = (next) => setItems(next);
    listeners.add(handler);
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY) setItems(read());
    };
    window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(handler);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const add = useCallback((product, qty = 1) => setItems(addToCart(product, qty)), []);
  const update = useCallback((id, qty) => setItems(setQty(id, qty)), []);
  const remove = useCallback((id) => setItems(removeFromCart(id)), []);
  const clear = useCallback(() => setItems(clearCart()), []);

  return {
    items,
    total: getCartTotal(items),
    count: getCartCount(items),
    add,
    update,
    remove,
    clear,
  };
}
