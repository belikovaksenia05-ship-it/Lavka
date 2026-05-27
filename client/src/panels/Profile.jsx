import React from 'react';
import {
  Group, Header, SimpleCell, Avatar, Div, Title, Text, Placeholder,
} from '@vkontakte/vkui';
import { Icon28UserCircleOutline } from '@vkontakte/icons';

export default function Profile({ user, me }) {
  if (!user) {
    return (
      <Placeholder icon={<Icon28UserCircleOutline width={56} height={56} />}>
        Откройте приложение через VK, чтобы увидеть профиль.
      </Placeholder>
    );
  }

  return (
    <>
      <Group>
        <Div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Avatar size={72} src={user.photo_200} />
          <div>
            <Title level="2">{user.first_name} {user.last_name}</Title>
            <Text>ID: {user.id}</Text>
            {me?.is_admin && (
              <Text style={{ color: 'var(--vkui--color_text_accent)' }}>
                Администратор
              </Text>
            )}
          </div>
        </Div>
      </Group>

      <Group header={<Header>О приложении</Header>}>
        <SimpleCell disabled subtitle="Витрина товаров и услуг">VK Mini App</SimpleCell>
        <SimpleCell disabled subtitle="Найдите интересные товары, услуги, добавляйте в избранное и связывайтесь с продавцами в один клик">Как это работает</SimpleCell>
      </Group>
    </>
  );
}
