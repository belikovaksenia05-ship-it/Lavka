import React, { useEffect, useState, useMemo } from 'react';
import {
  Group, Header, Div, Button, Gallery, Spinner, Placeholder,
  SimpleCell, Avatar, ButtonGroup, IconButton, Title, Text, Textarea, FormItem, Footer,
} from '@vkontakte/vkui';
import {
  Icon24Favorite, Icon24FavoriteOutline, Icon24MessageOutline,
  Icon24Add, Icon24CheckCircleOn, Icon24DeleteOutline,
} from '@vkontakte/icons';
import { api } from '../api/client.js';
import { useCart } from '../cart.js';

function Stars({ value, onChange, size = 28, readOnly = false }) {
  return (
    <div style={{ display: 'flex', gap: 4 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          role={readOnly ? undefined : 'button'}
          onClick={readOnly ? undefined : () => onChange?.(n)}
          style={{
            cursor: readOnly ? 'default' : 'pointer',
            fontSize: size,
            lineHeight: 1,
            color: n <= value ? '#ffa000' : 'var(--vkui--color_icon_secondary)',
            userSelect: 'none',
          }}
        >
          {n <= value ? '★' : '☆'}
        </span>
      ))}
    </div>
  );
}

export default function ProductDetail({
  productId, me, onOpenChat, onAddToCart, onGoToCart, onEdit, onDeleted, onSnack,
}) {
  const cart = useCart();
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reviews, setReviews] = useState({ items: [], average: 0, count: 0 });
  const [myRating, setMyRating] = useState(5);
  const [myText, setMyText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const inCartQty = useMemo(() => {
    const found = cart.items.find((it) => it.product_id === Number(productId));
    return found ? found.qty : 0;
  }, [cart.items, productId]);

  useEffect(() => {
    if (!productId) return;
    setLoading(true);
    api.get(productId)
      .then(setItem)
      .catch(() => setItem(null))
      .finally(() => setLoading(false));
    api.reviews(productId)
      .then(setReviews)
      .catch(() => setReviews({ items: [], average: 0, count: 0 }));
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

  const submitReview = async () => {
    setSubmitting(true);
    try {
      await api.addReview(item.id, { rating: myRating, text: myText.trim() });
      setMyText('');
      setMyRating(5);
      const fresh = await api.reviews(item.id);
      setReviews(fresh);
      setItem((p) => ({ ...p, rating_avg: fresh.average, rating_count: fresh.count }));
      onSnack?.('Спасибо за отзыв!');
    } catch (err) {
      onSnack?.('Не удалось отправить отзыв. Войдите через VK.');
    } finally {
      setSubmitting(false);
    }
  };

  const removeProduct = async () => {
    if (!window.confirm('Удалить это объявление?')) return;
    try {
      await api.remove(item.id);
      onDeleted?.();
    } catch {
      onSnack?.('Не удалось удалить объявление');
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
            {item.category_name ? ` · ${item.category_name}` : ''}
          </Text>
          {item.rating_count > 0 && (
            <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Stars value={Math.round(item.rating_avg)} size={18} readOnly />
              <Text style={{ color: 'var(--vkui--color_text_secondary)' }}>
                {Number(item.rating_avg).toLocaleString('ru-RU')} · {item.rating_count} отз.
              </Text>
            </div>
          )}
          {item.status && item.status !== 'approved' && (
            <Text style={{ marginTop: 8, color: '#e67700' }}>
              {item.status === 'pending' ? 'На модерации — видно только вам' : 'Отклонено модератором'}
            </Text>
          )}
        </Div>

        {item.description && (
          <Div>
            <Text style={{ whiteSpace: 'pre-wrap' }}>{item.description}</Text>
          </Div>
        )}

        <SimpleCell
          before={<Avatar src={item.owner_avatar} size={40} />}
          subtitle="Продавец"
          disabled
        >
          {item.seller_name || 'Продавец'}
        </SimpleCell>

        <Div>
          <ButtonGroup mode="vertical" stretched>
            <ButtonGroup mode="horizontal" stretched>
              {inCartQty > 0 ? (
                <Button size="l" stretched mode="secondary" before={<Icon24CheckCircleOn />} onClick={() => onGoToCart?.()}>
                  В корзине: {inCartQty}
                </Button>
              ) : (
                <Button size="l" stretched mode="primary" before={<Icon24Add />} onClick={() => onAddToCart?.(item)}>
                  В корзину
                </Button>
              )}
              <IconButton onClick={toggleFav} label="favorite" style={{
                border: '1px solid var(--vkui--color_separator_primary)',
                borderRadius: 12, width: 48,
              }}>
                {item.is_favorite ? <Icon24Favorite fill="#e64646" /> : <Icon24FavoriteOutline />}
              </IconButton>
            </ButtonGroup>
            <Button size="m" stretched mode="tertiary" before={<Icon24MessageOutline />} onClick={() => onOpenChat?.()}>
              Связаться с продавцом
            </Button>
            {item.can_edit && (
              <ButtonGroup mode="horizontal" stretched>
                <Button size="m" stretched mode="secondary" onClick={() => onEdit?.(item)}>
                  Редактировать
                </Button>
                <Button size="m" stretched mode="secondary" appearance="negative" before={<Icon24DeleteOutline />} onClick={removeProduct}>
                  Удалить
                </Button>
              </ButtonGroup>
            )}
          </ButtonGroup>
        </Div>
      </Group>

      <Group header={<Header>Отзывы {reviews.count > 0 ? `(${reviews.count})` : ''}</Header>}>
        <Div>
          <Text style={{ marginBottom: 8, fontWeight: 600 }}>Оставить отзыв</Text>
          <Stars value={myRating} onChange={setMyRating} />
        </Div>
        <FormItem top="Комментарий">
          <Textarea
            value={myText}
            onChange={(e) => setMyText(e.target.value)}
            placeholder="Поделитесь впечатлением о товаре или услуге"
          />
        </FormItem>
        <Div>
          <Button size="l" stretched loading={submitting} disabled={submitting} onClick={submitReview}>
            Отправить отзыв
          </Button>
        </Div>

        {reviews.items.length === 0 ? (
          <Footer>Пока нет отзывов — будьте первым.</Footer>
        ) : (
          reviews.items.map((r) => (
            <SimpleCell
              key={r.id}
              before={<Avatar src={r.author_avatar} size={40} />}
              subtitle={<Stars value={r.rating} size={14} readOnly />}
              multiline
              disabled
            >
              <div style={{ fontWeight: 600 }}>{r.author_name || 'Покупатель'}</div>
              {r.text && <div style={{ marginTop: 2 }}>{r.text}</div>}
            </SimpleCell>
          ))
        )}
      </Group>
    </>
  );
}
