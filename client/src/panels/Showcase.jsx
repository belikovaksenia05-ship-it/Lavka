import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Group, Card, CardGrid, ContentCard, Search, Spinner, Placeholder,
  HorizontalScroll, HorizontalCell, Div, IconButton, Tappable,
  FormItem, Input, ChipsSelect, Header, Footer, Counter,
} from '@vkontakte/vkui';
import {
  Icon24FavoriteOutline, Icon24Favorite, Icon28ShoppingCartOutline,
} from '@vkontakte/icons';
import { api } from '../api/client.js';

const KINDS = [
  { value: '', label: 'Всё' },
  { value: 'product', label: 'Товары' },
  { value: 'service', label: 'Услуги' },
];

const PRODUCT_CATEGORIES = [
  { value: '', label: 'Любая' },
  { value: 'men', label: 'Мужские' },
  { value: 'women', label: 'Женские' },
  { value: 'kids', label: 'Детские' },
];

const SERVICE_CATEGORIES = [
  { value: '', label: 'Любая' },
  { value: 'tutor', label: 'Репетитор' },
  { value: 'dance', label: 'Танцы' },
  { value: 'coach', label: 'Тренер' },
];

const SORTS = [
  { value: 'new', label: 'Сначала новые' },
  { value: 'price_asc', label: 'Цена ↑' },
  { value: 'price_desc', label: 'Цена ↓' },
];

function ChipsRow({ items, value, onChange }) {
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
              background: value === i.value ? 'var(--vkui--color_background_accent)' : 'var(--vkui--color_background_secondary)',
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

export default function Showcase({ onOpen, onSnack }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('');
  const [category, setCategory] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('new');

  const categories = kind === 'service' ? SERVICE_CATEGORIES : PRODUCT_CATEGORIES;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.list({
        kind, category, minPrice, maxPrice,
        sort: sort === 'new' ? '' : sort,
        search,
      });
      setItems(data);
    } catch (e) {
      onSnack?.('Не удалось загрузить витрину');
    } finally {
      setLoading(false);
    }
  }, [kind, category, minPrice, maxPrice, sort, search, onSnack]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    setCategory('');
  }, [kind]);

  const toggleFav = async (item) => {
    try {
      if (item.is_favorite) await api.removeFavorite(item.id);
      else await api.addFavorite(item.id);
      setItems((arr) => arr.map((p) => p.id === item.id ? { ...p, is_favorite: !p.is_favorite } : p));
    } catch {
      onSnack?.('Войдите через VK, чтобы добавлять в избранное');
    }
  };

  return (
    <>
      <Search value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Поиск по витрине" />

      <Group header={<Header>Тип</Header>}>
        <ChipsRow items={KINDS} value={kind} onChange={setKind} />
      </Group>

      <Group header={<Header>Категория</Header>}>
        <ChipsRow items={categories} value={category} onChange={setCategory} />
      </Group>

      <Group header={<Header>Цена и сортировка</Header>}>
        <div style={{ display: 'flex', gap: 8, padding: '0 12px' }}>
          <FormItem top="От ₽" style={{ flex: 1, padding: 0 }}>
            <Input
              type="number"
              inputMode="numeric"
              placeholder="0"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
            />
          </FormItem>
          <FormItem top="До ₽" style={{ flex: 1, padding: 0 }}>
            <Input
              type="number"
              inputMode="numeric"
              placeholder="∞"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
            />
          </FormItem>
        </div>
        <ChipsRow items={SORTS} value={sort} onChange={setSort} />
      </Group>

      {loading ? (
        <Div><Spinner size="medium" /></Div>
      ) : items.length === 0 ? (
        <Placeholder icon={<Icon28ShoppingCartOutline width={56} height={56} />}>
          Ничего не найдено по выбранным фильтрам
        </Placeholder>
      ) : (
        <Group header={<Header indicator={<Counter mode="prominent">{items.length}</Counter>}>Найдено</Header>}>
          <CardGrid size="l">
            {items.map((p) => (
              <ContentCard
                key={p.id}
                onClick={() => onOpen?.(p.id)}
                src={p.photos?.[0] || 'https://images.unsplash.com/photo-1513708927688-890fe41c2e99?w=800'}
                subtitle={
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>{p.kind === 'service' ? 'Услуга' : 'Товар'} · {labelOf(p)}</span>
                    <IconButton
                      onClick={(e) => { e.stopPropagation(); toggleFav(p); }}
                      label="favorite"
                    >
                      {p.is_favorite ? <Icon24Favorite fill="#e64646" /> : <Icon24FavoriteOutline />}
                    </IconButton>
                  </div>
                }
                header={p.title}
                caption={
                  <strong style={{ color: 'var(--vkui--color_text_accent)' }}>
                    {formatPrice(p.price)} ₽
                  </strong>
                }
                maxHeight={180}
              />
            ))}
          </CardGrid>
        </Group>
      )}
      <Footer>Витрина обновляется в реальном времени</Footer>
    </>
  );
}

function labelOf(p) {
  const all = [...PRODUCT_CATEGORIES, ...SERVICE_CATEGORIES];
  const f = all.find((c) => c.value === p.category);
  return f ? f.label.toLowerCase() : 'без категории';
}

function formatPrice(n) {
  const v = Number(n) || 0;
  return v.toLocaleString('ru-RU');
}
