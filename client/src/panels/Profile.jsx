import React, { useEffect, useState, useCallback } from 'react';
import {
  Group, Header, SimpleCell, Avatar, Div, Title, Text, Placeholder,
  Spinner, Button, ButtonGroup, Footer, Counter,
} from '@vkontakte/vkui';
import {
  Icon28UserCircleOutline, Icon28FavoriteOutline, Icon28CheckCircleOutline,
  Icon24DeleteOutline,
} from '@vkontakte/icons';
import { api } from '../api/client.js';
import { ChipsRow, formatPrice } from '../components/catalog-ui.jsx';

const STATUS_LABEL = {
  pending: 'на модерации',
  approved: 'опубликовано',
  rejected: 'отклонено',
};

function ProductRow({ p, onOpen, after }) {
  return (
    <SimpleCell
      before={<Avatar size={48} mode="image" src={p.photos?.[0] || p.category_image_url} style={{ borderRadius: 10 }} />}
      subtitle={`${formatPrice(p.price)} ₽ · ${p.category_name || (p.kind === 'service' ? 'услуга' : 'товар')}`}
      onClick={onOpen ? () => onOpen(p.id) : undefined}
      after={after}
      multiline
    >
      {p.title}
    </SimpleCell>
  );
}

export default function Profile({ user, me, isAdmin, onOpen, onEdit, onSnack }) {
  const [section, setSection] = useState('info');
  const [favorites, setFavorites] = useState([]);
  const [mine, setMine] = useState([]);
  const [queue, setQueue] = useState({ products: [], categories: [], total: 0 });
  const [loading, setLoading] = useState(false);

  const loadFavorites = useCallback(() => {
    setLoading(true);
    api.favorites().then(setFavorites).catch(() => onSnack?.('Войдите через VK')).finally(() => setLoading(false));
  }, [onSnack]);

  const loadMine = useCallback(() => {
    setLoading(true);
    api.list({ mine: 1 }).then(setMine).catch(() => onSnack?.('Войдите через VK')).finally(() => setLoading(false));
  }, [onSnack]);

  const loadQueue = useCallback(() => {
    setLoading(true);
    api.moderationQueue().then(setQueue).catch(() => onSnack?.('Доступно только администратору')).finally(() => setLoading(false));
  }, [onSnack]);

  useEffect(() => {
    if (section === 'favorites') loadFavorites();
    else if (section === 'mine') loadMine();
    else if (section === 'moderation') loadQueue();
  }, [section, loadFavorites, loadMine, loadQueue]);

  if (!user) {
    return (
      <Placeholder icon={<Icon28UserCircleOutline width={56} height={56} />}>
        Откройте приложение через VK, чтобы увидеть профиль.
      </Placeholder>
    );
  }

  const sections = [
    { value: 'info', label: 'Профиль' },
    { value: 'favorites', label: 'Избранное' },
    { value: 'mine', label: 'Мои объявления' },
    ...(isAdmin ? [{ value: 'moderation', label: `Модерация${queue.total ? ` (${queue.total})` : ''}` }] : []),
  ];

  const moderateProduct = async (id, action) => {
    try {
      await api.moderateProduct(id, action);
      onSnack?.(action === 'approve' ? 'Объявление опубликовано' : 'Объявление отклонено');
      loadQueue();
    } catch {
      onSnack?.('Не удалось обработать заявку');
    }
  };
  const moderateCategory = async (slug, action) => {
    try {
      await api.moderateCategory(slug, action);
      onSnack?.(action === 'approve' ? 'Категория опубликована' : 'Категория отклонена');
      loadQueue();
    } catch {
      onSnack?.('Не удалось обработать заявку');
    }
  };

  return (
    <>
      <Group>
        <Div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Avatar size={72} src={user.photo_200} />
          <div>
            <Title level="2">{user.first_name} {user.last_name}</Title>
            <Text>ID: {user.id}</Text>
            {isAdmin && (
              <Text style={{ color: 'var(--vkui--color_text_accent)' }}>Администратор</Text>
            )}
          </div>
        </Div>
        <ChipsRow items={sections} value={section} onChange={setSection} />
      </Group>

      {section === 'info' && (
        <Group header={<Header>О приложении</Header>}>
          <SimpleCell disabled subtitle="Витрина товаров и услуг">VK Mini App</SimpleCell>
          <SimpleCell disabled subtitle="Добавляйте товары в корзину, оформляйте заказ и связывайтесь с продавцом в один клик">
            Как это работает
          </SimpleCell>
          {!isAdmin && (
            <SimpleCell disabled subtitle="Вы можете добавлять товары и категории — они появятся после подтверждения администратором">
              Публикация
            </SimpleCell>
          )}
        </Group>
      )}

      {section === 'favorites' && (
        loading ? <Div><Spinner /></Div> : (
          favorites.length === 0 ? (
            <Placeholder icon={<Icon28FavoriteOutline width={56} height={56} />}>
              Пока пусто. Добавляйте товары в избранное на витрине.
            </Placeholder>
          ) : (
            <Group header={<Header>Избранное</Header>}>
              {favorites.map((p) => <ProductRow key={p.id} p={p} onOpen={onOpen} />)}
            </Group>
          )
        )
      )}

      {section === 'mine' && (
        loading ? <Div><Spinner /></Div> : (
          mine.length === 0 ? (
            <Placeholder>Вы ещё не размещали объявлений.</Placeholder>
          ) : (
            <Group header={<Header>Мои объявления</Header>}>
              {mine.map((p) => (
                <ProductRow
                  key={p.id}
                  p={p}
                  onOpen={onOpen}
                  after={
                    <ButtonGroup mode="horizontal">
                      <Button size="s" mode="secondary" onClick={(e) => { e.stopPropagation(); onEdit?.(p); }}>Изм.</Button>
                    </ButtonGroup>
                  }
                />
              ))}
              <Footer>Серым отмечены объявления на модерации/отклонённые.</Footer>
            </Group>
          )
        )
      )}

      {section === 'moderation' && isAdmin && (
        loading ? <Div><Spinner /></Div> : (
          queue.total === 0 ? (
            <Placeholder icon={<Icon28CheckCircleOutline width={56} height={56} />}>
              Заявок на модерацию нет.
            </Placeholder>
          ) : (
            <>
              {queue.products.length > 0 && (
                <Group header={<Header indicator={<Counter mode="prominent">{queue.products.length}</Counter>}>Товары на модерации</Header>}>
                  {queue.products.map((p) => (
                    <ProductRow
                      key={p.id}
                      p={p}
                      onOpen={onOpen}
                      after={
                        <ButtonGroup mode="horizontal">
                          <Button size="s" mode="primary" onClick={(e) => { e.stopPropagation(); moderateProduct(p.id, 'approve'); }}>Опубл.</Button>
                          <Button size="s" mode="secondary" appearance="negative" onClick={(e) => { e.stopPropagation(); moderateProduct(p.id, 'reject'); }}>Откл.</Button>
                        </ButtonGroup>
                      }
                    />
                  ))}
                </Group>
              )}
              {queue.categories.length > 0 && (
                <Group header={<Header indicator={<Counter mode="prominent">{queue.categories.length}</Counter>}>Категории на модерации</Header>}>
                  {queue.categories.map((c) => (
                    <SimpleCell
                      key={c.slug}
                      before={<Avatar size={48} src={c.image_url} />}
                      subtitle={`${c.group_name || 'без группы'} · ${c.slug}`}
                      after={
                        <ButtonGroup mode="horizontal">
                          <Button size="s" mode="primary" onClick={() => moderateCategory(c.slug, 'approve')}>Опубл.</Button>
                          <Button size="s" mode="secondary" appearance="negative" before={<Icon24DeleteOutline />} onClick={() => moderateCategory(c.slug, 'reject')}>Откл.</Button>
                        </ButtonGroup>
                      }
                      multiline
                    >
                      {c.name}
                    </SimpleCell>
                  ))}
                </Group>
              )}
            </>
          )
        )
      )}
    </>
  );
}
