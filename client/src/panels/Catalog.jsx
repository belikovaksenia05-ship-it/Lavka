import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Group, CardGrid, Card, Spinner, Placeholder, Div, Header, Footer, Counter, Tappable,
} from '@vkontakte/vkui';
import { Icon28GridLayoutOutline } from '@vkontakte/icons';
import { api } from '../api/client.js';
import { useCart } from '../cart.js';
import { ProductCard, FiltersBar, pluralizeProducts } from '../components/catalog-ui.jsx';

const FALLBACK_IMG = '/demo-images/cat-women-dresses.png';

function Tile({ image, title, subtitle, onClick }) {
  return (
    <Card mode="shadow" style={{ overflow: 'hidden' }}>
      <Tappable onClick={onClick} style={{ width: '100%' }}>
        <div style={{ width: '100%', height: 140, background: '#eef0f3' }}>
          <img
            src={image || FALLBACK_IMG}
            alt={title}
            loading="lazy"
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        </div>
        <Div>
          <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 4, color: 'var(--vkui--color_text_primary)' }}>
            {title}
          </div>
          {subtitle ? (
            <div style={{ fontSize: 13, color: 'var(--vkui--color_text_secondary)' }}>{subtitle}</div>
          ) : null}
        </Div>
      </Tappable>
    </Card>
  );
}

function Breadcrumb({ onBack, label }) {
  return (
    <div style={{ padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
      <Tappable
        onClick={onBack}
        style={{
          padding: '8px 12px', borderRadius: 8,
          background: 'var(--vkui--color_background_secondary)',
          color: 'var(--vkui--color_text_primary)',
          fontSize: 14, fontWeight: 500, whiteSpace: 'nowrap',
        }}
      >
        ← Назад
      </Tappable>
      <div style={{
        fontSize: 16, fontWeight: 700, color: 'var(--vkui--color_text_primary)',
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
      }}>
        {label}
      </div>
    </div>
  );
}

export default function Catalog({ onOpen, onAddToCart, onGoToCart, onSnack }) {
  const cart = useCart();
  const [level, setLevel] = useState('groups'); // groups | categories | products
  const [groups, setGroups] = useState([]);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [activeGroup, setActiveGroup] = useState(null);
  const [activeCategory, setActiveCategory] = useState(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('new');

  const cartQty = useMemo(() => {
    const map = new Map();
    cart.items.forEach((it) => map.set(it.product_id, it.qty));
    return map;
  }, [cart.items]);

  useEffect(() => {
    setLoading(true);
    api.groups()
      .then((rows) => setGroups(rows))
      .catch(() => onSnack?.('Не удалось загрузить группы'))
      .finally(() => setLoading(false));
  }, [onSnack]);

  const openGroup = async (g) => {
    setActiveGroup(g);
    setLevel('categories');
    setLoading(true);
    try {
      const rows = await api.categories({ group: g.slug });
      setCategories(rows);
    } catch {
      onSnack?.('Не удалось загрузить категории');
    } finally {
      setLoading(false);
    }
  };

  const loadProducts = useCallback(async (categorySlug) => {
    setLoading(true);
    try {
      const data = await api.list({
        category: categorySlug,
        minPrice, maxPrice,
        sort: sort === 'new' ? '' : sort,
        search,
      });
      setItems(data);
    } catch {
      onSnack?.('Не удалось загрузить товары');
    } finally {
      setLoading(false);
    }
  }, [minPrice, maxPrice, sort, search, onSnack]);

  const openCategory = (c) => {
    setActiveCategory(c);
    setSearch(''); setMinPrice(''); setMaxPrice(''); setSort('new');
    setLevel('products');
  };

  useEffect(() => {
    if (level === 'products' && activeCategory) {
      const t = setTimeout(() => loadProducts(activeCategory.slug), 200);
      return () => clearTimeout(t);
    }
  }, [level, activeCategory, loadProducts]);

  const toggleFav = async (item) => {
    try {
      if (item.is_favorite) await api.removeFavorite(item.id);
      else await api.addFavorite(item.id);
      setItems((arr) => arr.map((p) => (p.id === item.id ? { ...p, is_favorite: !p.is_favorite } : p)));
    } catch {
      onSnack?.('Войдите через VK, чтобы добавлять в избранное');
    }
  };

  if (level === 'groups') {
    return (
      <>
        <Group header={<Header>Категории магазина</Header>}>
          {loading ? (
            <Div><Spinner size="m" /></Div>
          ) : groups.length === 0 ? (
            <Placeholder icon={<Icon28GridLayoutOutline width={56} height={56} />}>
              Группы появятся, когда администратор их добавит.
            </Placeholder>
          ) : (
            <CardGrid size="l">
              {groups.map((g) => (
                <Tile
                  key={g.slug}
                  image={g.image_url}
                  title={g.name}
                  subtitle={`${g.categories_count} категорий · ${g.products_count} ${pluralizeProducts(g.products_count)}`}
                  onClick={() => openGroup(g)}
                />
              ))}
            </CardGrid>
          )}
        </Group>
        <Footer>Выберите группу, чтобы открыть категории</Footer>
      </>
    );
  }

  if (level === 'categories') {
    return (
      <>
        <Breadcrumb onBack={() => { setLevel('groups'); setActiveGroup(null); }} label={activeGroup?.name} />
        {loading ? (
          <Div><Spinner size="m" /></Div>
        ) : categories.length === 0 ? (
          <Placeholder icon={<Icon28GridLayoutOutline width={56} height={56} />}>
            В этой группе пока нет категорий.
          </Placeholder>
        ) : (
          <Group header={<Header>Категории</Header>}>
            <CardGrid size="l">
              {categories.map((c) => (
                <Tile
                  key={c.slug}
                  image={c.image_url}
                  title={c.name}
                  subtitle={`${c.products_count} ${pluralizeProducts(c.products_count)}`}
                  onClick={() => openCategory(c)}
                />
              ))}
            </CardGrid>
          </Group>
        )}
      </>
    );
  }

  return (
    <>
      <Breadcrumb onBack={() => { setLevel('categories'); setActiveCategory(null); setItems([]); }} label={activeCategory?.name} />
      <FiltersBar
        search={search} setSearch={setSearch}
        minPrice={minPrice} setMinPrice={setMinPrice}
        maxPrice={maxPrice} setMaxPrice={setMaxPrice}
        sort={sort} setSort={setSort}
        showKind={false}
      />
      {loading ? (
        <Div><Spinner size="m" /></Div>
      ) : items.length === 0 ? (
        <Placeholder icon={<Icon28GridLayoutOutline width={56} height={56} />}>
          В этой категории пока ничего не найдено.
        </Placeholder>
      ) : (
        <Group header={
          <Header indicator={<Counter mode="prominent">{items.length}</Counter>}>
            Товары категории
          </Header>
        }>
          <CardGrid size="l">
            {items.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                onOpen={onOpen}
                onToggleFav={toggleFav}
                onAddToCart={onAddToCart}
                onGoToCart={onGoToCart}
                inCartQty={cartQty.get(p.id) || 0}
              />
            ))}
          </CardGrid>
        </Group>
      )}
    </>
  );
}
