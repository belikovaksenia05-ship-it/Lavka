import React from 'react';
import {
  Card, Div, IconButton, Button, Tappable, HorizontalScroll,
  Search, FormItem, Input,
} from '@vkontakte/vkui';
import {
  Icon24FavoriteOutline, Icon24Favorite, Icon24Add, Icon24CheckCircleOn,
} from '@vkontakte/icons';

export const SORTS = [
  { value: 'new', label: 'Сначала новые' },
  { value: 'price_asc', label: 'Цена ↑' },
  { value: 'price_desc', label: 'Цена ↓' },
];

export const KINDS = [
  { value: '', label: 'Всё' },
  { value: 'product', label: 'Товары' },
  { value: 'service', label: 'Услуги' },
];

export function formatPrice(n) {
  const v = Number(n) || 0;
  return v.toLocaleString('ru-RU');
}

export function pluralizeProducts(n) {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return 'товаров';
  if (last === 1) return 'товар';
  if (last >= 2 && last <= 4) return 'товара';
  return 'товаров';
}

const FALLBACK_IMG = '/demo-images/cat-women-dresses.png';

export function ChipsRow({ items, value, onChange }) {
  return (
    <HorizontalScroll showArrows={false}>
      <div style={{ display: 'flex', gap: 8, padding: '4px 12px' }}>
        {items.map((i) => (
          <Tappable
            key={i.value}
            onClick={() => onChange(i.value)}
            style={{
              padding: '8px 14px',
              borderRadius: 999,
              background: value === i.value
                ? 'var(--vkui--color_background_accent)'
                : 'var(--vkui--color_background_secondary)',
              color: value === i.value ? '#fff' : 'var(--vkui--color_text_primary)',
              whiteSpace: 'nowrap',
              fontSize: 14,
              fontWeight: 500,
            }}
          >
            {i.label}
          </Tappable>
        ))}
      </div>
    </HorizontalScroll>
  );
}

export function FiltersBar({
  search, setSearch, minPrice, setMinPrice, maxPrice, setMaxPrice,
  sort, setSort, kind, setKind, showKind = true,
}) {
  return (
    <>
      <Search value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Поиск по названию" />
      {showKind && <ChipsRow items={KINDS} value={kind} onChange={setKind} />}
      <div style={{ display: 'flex', gap: 8, padding: '4px 12px 0' }}>
        <FormItem top="Цена от, ₽" style={{ flex: 1, padding: 0 }}>
          <Input
            type="number" inputMode="numeric" placeholder="0"
            value={minPrice} onChange={(e) => setMinPrice(e.target.value)}
          />
        </FormItem>
        <FormItem top="до, ₽" style={{ flex: 1, padding: 0 }}>
          <Input
            type="number" inputMode="numeric" placeholder="∞"
            value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)}
          />
        </FormItem>
      </div>
      <ChipsRow items={SORTS} value={sort} onChange={setSort} />
    </>
  );
}

function Rating({ avg, count }) {
  if (!count) return null;
  return (
    <div style={{ fontSize: 13, color: 'var(--vkui--color_text_secondary)', marginTop: 4 }}>
      ★ {Number(avg).toLocaleString('ru-RU')} · {count}
    </div>
  );
}

export function ProductCard({ product, onOpen, onToggleFav, onAddToCart, onGoToCart, inCartQty = 0 }) {
  const categoryLabel = product.category_name || (product.kind === 'service' ? 'Услуга' : 'Товар');
  return (
    <Card mode="shadow" style={{ overflow: 'hidden' }}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen?.(product.id)}
        onKeyDown={(e) => { if (e.key === 'Enter') onOpen?.(product.id); }}
        style={{ cursor: 'pointer' }}
      >
        <div style={{ width: '100%', height: 190, background: '#f2f3f5' }}>
          <img
            src={product.photos?.[0] || product.category_image_url || FALLBACK_IMG}
            alt={product.title}
            loading="lazy"
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        </div>
        <Div style={{ paddingBottom: 10 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{
                fontSize: 16, fontWeight: 700, lineHeight: '20px',
                marginBottom: 6, color: 'var(--vkui--color_text_primary)',
              }}>
                {product.title}
              </div>
              <div style={{
                fontSize: 20, fontWeight: 800, marginBottom: 6,
                color: 'var(--vkui--color_text_accent)',
              }}>
                {formatPrice(product.price)} ₽
              </div>
              <div style={{
                fontSize: 13, lineHeight: '16px',
                color: 'var(--vkui--color_text_secondary)',
              }}>
                {product.kind === 'service' ? 'Услуга' : 'Товар'} · {categoryLabel}
              </div>
              <Rating avg={product.rating_avg} count={product.rating_count} />
            </div>
            {onToggleFav && (
              <IconButton
                onClick={(e) => { e.stopPropagation(); onToggleFav(product); }}
                label="favorite"
                style={{ flexShrink: 0 }}
              >
                {product.is_favorite
                  ? <Icon24Favorite fill="#e64646" />
                  : <Icon24FavoriteOutline />}
              </IconButton>
            )}
          </div>
        </Div>
      </div>
      <Div style={{ paddingTop: 0 }}>
        {inCartQty > 0 ? (
          <Button
            size="m"
            stretched
            mode="secondary"
            before={<Icon24CheckCircleOn />}
            onClick={(e) => { e.stopPropagation(); onGoToCart?.(); }}
          >
            В корзине: {inCartQty} — открыть
          </Button>
        ) : (
          <Button
            size="m"
            stretched
            mode="primary"
            before={<Icon24Add />}
            onClick={(e) => { e.stopPropagation(); onAddToCart?.(product); }}
          >
            В корзину
          </Button>
        )}
      </Div>
    </Card>
  );
}
