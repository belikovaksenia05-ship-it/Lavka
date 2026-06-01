import React, { useState } from 'react';
import bridge from '@vkontakte/vk-bridge';
import {
  Group, Div, Button, ButtonGroup, IconButton, Placeholder,
  SimpleCell, Avatar, Title, Text, FormItem, Input, Textarea, Footer,
} from '@vkontakte/vkui';
import { Icon24Add, Icon24MinusOutline, Icon24DeleteOutline, Icon24ShareOutline } from '@vkontakte/icons';
import { api } from '../api/client.js';
import { useCart } from '../cart.js';

const OPERATOR_VK = 'kim_ksenya';

async function copyToClipboard(text) {
  try {
    const r = await bridge.send('VKWebAppCopyText', { text });
    if (r && (r.result === true || r.success === true)) return true;
  } catch {
    // bridge unavailable, fall through
  }
  try {
    await navigator.clipboard?.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export default function Cart({ user, onSnack, onCheckout }) {
  const cart = useCart();
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastOrder, setLastOrder] = useState(null);
  const [lastMessage, setLastMessage] = useState('');

  const displayName = name.trim() || [user?.first_name, user?.last_name].filter(Boolean).join(' ').trim();
  const customerVk = user?.id ? `id${user.id}` : '';

  const buildMessage = (order) => {
    const lines = order.items.map(
      (it, i) => `${i + 1}) ${it.title} — ${it.qty} × ${Number(it.price).toLocaleString('ru-RU')} ₽`
    );
    const totalText = Number(order.total).toLocaleString('ru-RU');
    return [
      `Здравствуйте! Хочу оформить заказ № ${order.id}.`,
      '',
      ...lines,
      '',
      `Итого: ${totalText} ₽`,
      `Детали заказа: ${order.public_url}`,
      displayName ? `Имя: ${displayName}` : '',
      customerVk ? `VK: https://vk.com/${customerVk}` : '',
      note.trim() ? `Комментарий: ${note.trim()}` : '',
    ].filter(Boolean).join('\n');
  };

  const sendToOperator = async (order, messageText) => {
    try {
      await bridge.send('VKWebAppShare', { link: order.public_url });
      onSnack?.(`Заказ № ${order.id} отправлен. Спасибо!`);
      return;
    } catch {
      // share cancelled or unavailable
    }

    const copied = await copyToClipboard(messageText);
    onCheckout?.(order, messageText, copied);
  };

  const checkout = async () => {
    if (!cart.items.length) return;
    setSubmitting(true);
    try {
      const order = await api.createOrder({
        items: cart.items.map((it) => ({ product_id: it.product_id, qty: it.qty })),
        customer_name: displayName,
        customer_vk: customerVk,
        contact_note: note.trim(),
      });

      const messageText = buildMessage(order);
      setLastOrder(order);
      setLastMessage(messageText);
      cart.clear();
      if (order.notified) {
        onSnack?.(`Заказ № ${order.id} отправлен продавцу. Спасибо!`);
      } else {
        await sendToOperator(order, messageText);
      }
    } catch (err) {
      onSnack?.('Не удалось оформить заказ. Попробуйте ещё раз.');
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  if (lastOrder) {
    return (
      <Group>
        <Placeholder
          header={lastOrder.notified
            ? `Заказ № ${lastOrder.id} отправлен продавцу`
            : `Заказ № ${lastOrder.id} оформлен`}
          action={
            <ButtonGroup mode="vertical" stretched>
              <Button
                size="l"
                mode="primary"
                before={<Icon24ShareOutline />}
                onClick={() => sendToOperator(lastOrder, lastMessage)}
              >
                {lastOrder.notified ? 'Отправить ещё раз вручную' : 'Отправить ссылку оператору'}
              </Button>
              <Button
                size="m"
                mode="secondary"
                href={lastOrder.public_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Открыть карточку заказа
              </Button>
              <Button
                size="m"
                mode="tertiary"
                onClick={async () => {
                  const ok = await copyToClipboard(lastMessage);
                  onSnack?.(ok ? 'Текст заказа скопирован' : 'Не удалось скопировать');
                }}
              >
                Скопировать текст заказа
              </Button>
              <Button
                size="m"
                mode="tertiary"
                onClick={() => { setLastOrder(null); setLastMessage(''); }}
              >
                Вернуться к покупкам
              </Button>
            </ButtonGroup>
          }
        >
          {lastOrder.notified
            ? `Продавец уже получил ваш заказ в сообщениях. При желании можно продублировать ссылку вручную через чат с ${OPERATOR_VK}.`
            : `Нажмите «Отправить ссылку оператору» — откроется окно VK «Поделиться», выберите чат с ${OPERATOR_VK}, и заказ уйдёт карточкой с фото и суммой.`}
        </Placeholder>
      </Group>
    );
  };

  if (!cart.items.length) {
    return (
      <Placeholder
        header="Корзина пуста"
        action={null}
      >
        Добавьте товары на витрине, и они появятся здесь.
      </Placeholder>
    );
  }

  return (
    <>
      <Group>
        {cart.items.map((it) => (
          <SimpleCell
            key={it.product_id}
            before={<Avatar size={56} mode="image" src={it.photo} style={{ borderRadius: 10 }} />}
            subtitle={
              <span>
                {it.category_name ? `${it.category_name} · ` : ''}
                {Number(it.price).toLocaleString('ru-RU')} ₽
              </span>
            }
            after={
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <IconButton
                  onClick={() => cart.update(it.product_id, it.qty - 1)}
                  label="minus"
                  disabled={it.qty <= 1}
                >
                  <Icon24MinusOutline />
                </IconButton>
                <div style={{ minWidth: 24, textAlign: 'center', fontWeight: 600 }}>{it.qty}</div>
                <IconButton
                  onClick={() => cart.update(it.product_id, it.qty + 1)}
                  label="plus"
                >
                  <Icon24Add />
                </IconButton>
                <IconButton
                  onClick={() => cart.remove(it.product_id)}
                  label="remove"
                >
                  <Icon24DeleteOutline />
                </IconButton>
              </div>
            }
          >
            {it.title}
          </SimpleCell>
        ))}
      </Group>

      <Group>
        <FormItem top="Ваше имя">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={[user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'Как к вам обращаться?'}
          />
        </FormItem>
        <FormItem top="Комментарий к заказу (необязательно)">
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Например: размер, адрес доставки, удобное время связи"
          />
        </FormItem>
      </Group>

      <Group>
        <Div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
            <Text>Итого ({cart.count} шт.)</Text>
            <Title level="2">{cart.total.toLocaleString('ru-RU')} ₽</Title>
          </div>
          <ButtonGroup mode="vertical" stretched>
            <Button
              size="l"
              stretched
              mode="primary"
              loading={submitting}
              disabled={submitting}
              before={<Icon24ShareOutline />}
              onClick={checkout}
            >
              Оформить и отправить оператору
            </Button>
            <Button
              size="m"
              stretched
              mode="tertiary"
              onClick={() => cart.clear()}
            >
              Очистить корзину
            </Button>
          </ButtonGroup>
        </Div>
        <Footer>
          После оформления откроется окно VK «Поделиться» — выберите чат с {OPERATOR_VK}, и заказ уйдёт карточкой с фото, составом и суммой.
        </Footer>
      </Group>
    </>
  );
}
