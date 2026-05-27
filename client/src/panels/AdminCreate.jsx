import React, { useState, useRef } from 'react';
import {
  Group, FormItem, Input, Textarea, Select, Button, Div, File,
  ButtonGroup, Placeholder, Header, Card,
} from '@vkontakte/vkui';
import { Icon28AddOutline, Icon24Camera, Icon24VideoOutline } from '@vkontakte/icons';
import { api } from '../api/client.js';

export default function AdminCreate({ me, user, onCreated, onSnack }) {
  const [kind, setKind] = useState('product');
  const [category, setCategory] = useState('women');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [photos, setPhotos] = useState([]);
  const [videos, setVideos] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const photoInput = useRef(null);
  const videoInput = useRef(null);

  const categoryOptions = kind === 'service'
    ? [
        { value: 'tutor', label: 'Репетитор' },
        { value: 'dance', label: 'Танцы' },
        { value: 'coach', label: 'Тренер' },
      ]
    : [
        { value: 'women', label: 'Женские' },
        { value: 'men', label: 'Мужские' },
        { value: 'kids', label: 'Детские' },
      ];

  if (!user) {
    return (
      <Placeholder icon={<Icon28AddOutline width={56} height={56} />}>
        Откройте приложение через VK, чтобы публиковать объявления.
      </Placeholder>
    );
  }

  const handleUpload = async (e, kindOfMedia) => {
    const files = e.target.files;
    if (!files || !files.length) return;
    setUploading(true);
    try {
      const res = await api.upload(files);
      const urls = res.files.map((f) => f.url);
      if (kindOfMedia === 'photo') setPhotos((p) => [...p, ...urls]);
      else setVideos((v) => [...v, ...urls]);
    } catch (err) {
      onSnack?.('Ошибка загрузки файла');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const submit = async () => {
    if (!title.trim()) return onSnack?.('Введите заголовок');
    if (!price || Number(price) < 0) return onSnack?.('Укажите цену');

    setSaving(true);
    try {
      await api.create({
        kind, category, title, description,
        price: Number(price),
        photos, videos,
        contact_vk_id: user.id,
      });
      setTitle(''); setDescription(''); setPrice(''); setPhotos([]); setVideos([]);
      onCreated?.();
    } catch (err) {
      onSnack?.('Не удалось сохранить: ' + (err.message || ''));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Group header={<Header>Что публикуем</Header>}>
        <FormItem top="Тип">
          <Select
            value={kind}
            onChange={(e) => { setKind(e.target.value); setCategory(e.target.value === 'service' ? 'tutor' : 'women'); }}
            options={[
              { value: 'product', label: 'Товар' },
              { value: 'service', label: 'Услуга' },
            ]}
          />
        </FormItem>
        <FormItem top="Категория">
          <Select value={category} onChange={(e) => setCategory(e.target.value)} options={categoryOptions} />
        </FormItem>
      </Group>

      <Group header={<Header>Описание</Header>}>
        <FormItem top="Заголовок">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Например, Игрушка ручной работы" />
        </FormItem>
        <FormItem top="Цена, ₽">
          <Input type="number" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" />
        </FormItem>
        <FormItem top="Описание">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Расскажите подробнее о товаре или услуге" />
        </FormItem>
      </Group>

      <Group header={<Header>Медиа</Header>}>
        <Div>
          <ButtonGroup mode="horizontal" stretched>
            <File
              before={<Icon24Camera />}
              accept="image/*"
              multiple
              onChange={(e) => handleUpload(e, 'photo')}
              disabled={uploading}
              getRef={photoInput}
            >
              Добавить фото
            </File>
            <File
              before={<Icon24VideoOutline />}
              accept="video/*"
              multiple
              onChange={(e) => handleUpload(e, 'video')}
              disabled={uploading}
              getRef={videoInput}
            >
              Добавить видео
            </File>
          </ButtonGroup>
        </Div>

        {photos.length > 0 && (
          <Div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {photos.map((u, i) => (
              <Card key={i} mode="shadow" style={{ width: 88, height: 88, overflow: 'hidden', position: 'relative' }}>
                <img src={u} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                <button
                  onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))}
                  style={{
                    position: 'absolute', top: 4, right: 4,
                    background: 'rgba(0,0,0,.6)', color: '#fff',
                    border: 0, borderRadius: 999, width: 22, height: 22, cursor: 'pointer',
                  }}
                >×</button>
              </Card>
            ))}
          </Div>
        )}

        {videos.length > 0 && (
          <Div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {videos.map((u, i) => (
              <Card key={i} mode="shadow" style={{ width: 160, padding: 4, position: 'relative' }}>
                <video src={u} style={{ width: '100%' }} controls />
                <button
                  onClick={() => setVideos((p) => p.filter((_, j) => j !== i))}
                  style={{
                    position: 'absolute', top: 4, right: 4,
                    background: 'rgba(0,0,0,.6)', color: '#fff',
                    border: 0, borderRadius: 999, width: 22, height: 22, cursor: 'pointer',
                  }}
                >×</button>
              </Card>
            ))}
          </Div>
        )}
      </Group>

      <Div>
        <Button size="l" stretched loading={saving} onClick={submit}>
          Опубликовать
        </Button>
      </Div>
    </>
  );
}
