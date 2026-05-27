import React, { useEffect, useState } from 'react';
import {
  Group, CardGrid, ContentCard, Spinner, Placeholder, Div,
} from '@vkontakte/vkui';
import { Icon28FavoriteOutline } from '@vkontakte/icons';
import { api } from '../api/client.js';

export default function Favorites({ onOpen }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.favorites()
      .then(setItems)
      .catch(() => setError('Войдите через VK, чтобы пользоваться избранным'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Div><Spinner /></Div>;
  if (error) return <Placeholder icon={<Icon28FavoriteOutline width={56} height={56} />}>{error}</Placeholder>;
  if (!items.length) {
    return (
      <Placeholder icon={<Icon28FavoriteOutline width={56} height={56} />}>
        Пока пусто. Добавляйте товары в избранное на витрине.
      </Placeholder>
    );
  }

  return (
    <Group>
      <CardGrid size="l">
        {items.map((p) => (
          <ContentCard
            key={p.id}
            onClick={() => onOpen?.(p.id)}
            src={p.photos?.[0]}
            header={p.title}
            subtitle={p.kind === 'service' ? 'Услуга' : 'Товар'}
            caption={
              <strong style={{ color: 'var(--vkui--color_text_accent)' }}>
                {Number(p.price).toLocaleString('ru-RU')} ₽
              </strong>
            }
            maxHeight={180}
          />
        ))}
      </CardGrid>
    </Group>
  );
}
