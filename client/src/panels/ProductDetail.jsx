import React, { useEffect, useState } from 'react';
import {
  Group, Header, Div, Button, Gallery, Spinner, Placeholder,
  SimpleCell, Avatar, ButtonGroup, IconButton, Title, Text,
} from '@vkontakte/vkui';
import {
  Icon24Favorite, Icon24FavoriteOutline, Icon24MessageOutline,
} from '@vkontakte/icons';
import { api } from '../api/client.js';

export default function ProductDetail({ productId, onOpenChat, onSnack }) {
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!productId) return;
    setLoading(true);
    api.get(productId).then(setItem).catch(() => setItem(null)).finally(() => setLoading(false));
  }, [productId]);

  if (loading) return <Div><Spinner /></Div>;
  if (!item) return <Placeholder>Объявление не найдено</Placeholder>;

  const toggleFav = async () => {
    try {
      if (item.is_favorite) {
        await api.removeFavorite(item.id);
        setItem({ ...item, is_favorite: false });
      } else {
        await api.addFavorite(item.id);
        setItem({ ...item, is_favorite: true });
      }
    } catch {
      onSnack?.('Войдите через VK, чтобы добавлять в избранное');
    }
  };

  const photos = item.photos || [];
  const videos = item.videos || [];

  return (
    <>
      {photos.length > 0 && (
        <Gallery slideWidth="100%" bullets="dark" style={{ height: 280 }}>
          {photos.map((src, i) => (
            <div key={i} style={{
              width: '100%', height: 280, background: '#000',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          ))}
        </Gallery>
      )}

      {videos.length > 0 && (
        <Group header={<Header>Видео</Header>}>
          {videos.map((src, i) => (
            <Div key={i}>
              <video src={src} controls style={{ width: '100%', borderRadius: 12 }} />
            </Div>
          ))}
        </Group>
      )}

      <Group>
        <Div>
          <Title level="2" style={{ marginBottom: 8 }}>{item.title}</Title>
          <Title level="1" style={{ color: 'var(--vkui--color_text_accent)', marginBottom: 8 }}>
            {Number(item.price).toLocaleString('ru-RU')} ₽
          </Title>
          <Text>
            {item.kind === 'service' ? 'Услуга' : 'Товар'}
            {item.category ? ` · ${categoryLabel(item.category)}` : ''}
          </Text>
        </Div>

        {item.description && (
          <Div>
            <Text style={{ whiteSpace: 'pre-wrap' }}>{item.description}</Text>
          </Div>
        )}

        {(item.owner_first_name || item.owner_last_name) && (
          <SimpleCell
            before={<Avatar src={item.owner_avatar} size={40} />}
            subtitle="Продавец"
            disabled
          >
            {item.owner_first_name} {item.owner_last_name}
          </SimpleCell>
        )}

        <Div>
          <ButtonGroup mode="horizontal" stretched>
            <Button
              size="l"
              stretched
              mode="primary"
              before={<Icon24MessageOutline />}
              onClick={() => onOpenChat?.(item.contact_vk_id || item.owner_id)}
            >
              Связаться с продавцом
            </Button>
            <IconButton onClick={toggleFav} label="favorite" style={{
              border: '1px solid var(--vkui--color_separator_primary)',
              borderRadius: 12, width: 48,
            }}>
              {item.is_favorite ? <Icon24Favorite fill="#e64646" /> : <Icon24FavoriteOutline />}
            </IconButton>
          </ButtonGroup>
        </Div>
      </Group>
    </>
  );
}

function categoryLabel(cat) {
  const map = {
    men: 'Мужские', women: 'Женские', kids: 'Детские',
    tutor: 'Репетитор', dance: 'Танцы', coach: 'Тренер',
  };
  return map[cat] || cat;
}
