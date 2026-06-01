import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Group, CardGrid, Spinner, Placeholder, Div, Header, Footer, Counter,
} from '@vkontakte/vkui';
import { Icon28ShoppingCartOutline } from '@vkontakte/icons';
import { api } from '../api/client.js';
import { useCart } from '../cart.js';
import { ProductCard, FiltersBar, ChipsRow } from '../components/catalog-ui.jsx';

export default function Showcase({ onOpen, onAddToCart, onGoToCart, onSnack }) {
  const cart = useCart();
  const [groups, setGroups] = useState([]);
  const [group, setGroup] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('new');

  const cartQty = useMemo(() => {
    const map = new Map();
    cart.items.forEach((it) => map.set(it.product_id, it.qty));
    return map;
  }, [cart.items]);

  useEffect(() => {
    api.groups()
      .then((rows) => setGroups(rows))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.list({
        kind,
        group,
        minPrice,
        maxPrice,
        sort: sort === 'new' ? '' : sort,
        search,
      });
      setItems(data);
    } catch {
      onSnack?.('Не удалось загрузить товары');
    } finally {
      setLoading(false);
    }
  }, [kind, group, minPrice, maxPrice, sort, search, onSnack]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const toggleFav = async (item) => {
    try {
      if (item.is_favorite) await api.removeFavorite(item.id);
      else await api.addFavorite(item.id);
      setItems((arr) => arr.map((p) =>
        p.id === item.id ? { ...p, is_favorite: !p.is_favorite } : p
      ));
    } catch {
      onSnack?.('Войдите через VK, чтобы добавлять в избранное');
    }
  };

  const groupChips = useMemo(
    () => [{ value: '', label: 'Все группы' }, ...groups.map((g) => ({ value: g.slug, label: g.name }))],
    [groups]
  );

  return (
    <>
      <FiltersBar
        search={search} setSearch={setSearch}
        minPrice={minPrice} setMinPrice={setMinPrice}
        maxPrice={maxPrice} setMaxPrice={setMaxPrice}
        sort={sort} setSort={setSort}
        kind={kind} setKind={setKind}
        showKind
      />
      {groups.length > 0 && <ChipsRow items={groupChips} value={group} onChange={setGroup} />}

      {loading ? (
        <Div><Spinner size="m" /></Div>
      ) : items.length === 0 ? (
        <Placeholder icon={<Icon28ShoppingCartOutline width={56} height={56} />}>
          Ничего не найдено. Измените фильтры.
        </Placeholder>
      ) : (
        <Group header={
          <Header indicator={<Counter mode="prominent">{items.length}</Counter>}>
            Все объявления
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
      <Footer>Витрина показывает все одобренные товары и услуги</Footer>
    </>
  );
}
