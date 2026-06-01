import React, { useEffect, useState, useRef } from 'react';
import bridge from '@vkontakte/vk-bridge';
import {
  Group, FormItem, Input, Textarea, Select, Button, Div, File,
  ButtonGroup, Placeholder, Header, Card, SimpleCell, Avatar, Footer,
} from '@vkontakte/vkui';
import {
  Icon28AddOutline, Icon24Camera, Icon24VideoOutline, Icon24DeleteOutline,
  Icon24ShareOutline,
} from '@vkontakte/icons';
import { api } from '../api/client.js';

const OPERATOR_VK = 'kim_ksenya';
const OPERATOR_CHAT_URL = `https://vk.me/${OPERATOR_VK}`;

async function copyToClipboard(text) {
  try {
    const r = await bridge.send('VKWebAppCopyText', { text });
    if (r && (r.result === true || r.success === true)) return true;
  } catch {
    // fall through
  }
  try {
    await navigator.clipboard?.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export default function AdminCreate({ me, user, editProduct, onCreated, onCancelEdit, onSnack }) {
  const isAdmin = Boolean(me?.is_admin);
  const isEditing = Boolean(editProduct);
  const [pendingShare, setPendingShare] = useState(null);

  const [kind, setKind] = useState('product');
  const [groups, setGroups] = useState([]);
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [photos, setPhotos] = useState([]);
  const [videos, setVideos] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [groupForm, setGroupForm] = useState(emptyGroup());
  const [editingGroup, setEditingGroup] = useState('');
  const [categoryForm, setCategoryForm] = useState(emptyCategory());
  const [editingSlug, setEditingSlug] = useState('');
  const photoInput = useRef(null);
  const videoInput = useRef(null);

  const loadCategories = async () => {
    const rows = await api.categories();
    setCategories(rows);
    setCategory((current) => current || rows[0]?.slug || '');
  };
  const loadGroups = async () => {
    const rows = await api.groups();
    setGroups(rows);
    setGroupForm((f) => ({ ...f }));
    setCategoryForm((f) => ({ ...f, group_slug: f.group_slug || rows[0]?.slug || '' }));
  };

  useEffect(() => {
    loadGroups().catch(() => {});
    loadCategories().catch(() => onSnack?.('Не удалось загрузить категории'));
  }, []);

  // Prefill the form when entering edit mode.
  useEffect(() => {
    if (editProduct) {
      setKind(editProduct.kind || 'product');
      setCategory(editProduct.category || '');
      setTitle(editProduct.title || '');
      setDescription(editProduct.description || '');
      setPrice(String(editProduct.price ?? ''));
      setPhotos(Array.isArray(editProduct.photos) ? editProduct.photos : []);
      setVideos(Array.isArray(editProduct.videos) ? editProduct.videos : []);
      setPhotoUrl('');
    }
  }, [editProduct]);

  const categoryOptions = categories
    .filter((c) => c.kind === kind || c.kind === 'both')
    .map((c) => ({ value: c.slug, label: c.name }));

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
    } catch {
      onSnack?.('Ошибка загрузки файла');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const resetProductForm = () => {
    setTitle(''); setDescription(''); setPrice(''); setPhotoUrl(''); setPhotos([]); setVideos([]);
  };

  const submit = async () => {
    if (!title.trim()) return onSnack?.('Введите заголовок');
    if (!price || Number(price) < 0) return onSnack?.('Укажите цену');
    if (!category) return onSnack?.('Выберите категорию');

    setSaving(true);
    try {
      const allPhotos = [
        ...photos,
        ...photoUrl.split('\n').map((url) => url.trim()).filter(Boolean),
      ];
      const body = {
        kind, category, title, description,
        price: Number(price),
        photos: allPhotos, videos,
        contact_vk_id: user.id,
      };

      const resp = isEditing
        ? await api.update(editProduct.id, body)
        : await api.create(body);
      const pending = Boolean(resp?.moderation_pending);

      if (pending) {
        // Ask the author to allow community messages so we can notify them
        // about the moderation result. After they allow, send an instant
        // confirmation so they immediately see it works.
        if (me?.group_id) {
          bridge
            .send('VKWebAppAllowMessagesFromGroup', { group_id: Number(me.group_id) })
            .then((r) => {
              if (r && (r.result === true || r.result === 1)) {
                api.notifyAuthor(resp.id).catch(() => {});
              }
            })
            .catch(() => {});
        }
        // Show the "send to operator for approval" screen so the author can
        // forward the moderation link into chat with the owner.
        setPendingShare({
          id: resp.id,
          title: resp.title || title,
          url: resp.public_url || '',
          edited: isEditing,
        });
        if (!isEditing) resetProductForm();
      } else {
        if (!isEditing) resetProductForm();
        onCreated?.({ edited: isEditing, pending: false });
      }
    } catch (err) {
      onSnack?.('Не удалось сохранить: ' + (err.message || ''));
    } finally {
      setSaving(false);
    }
  };

  // ---- Groups (admin only) ----
  const saveGroup = async () => {
    if (!groupForm.slug.trim()) return onSnack?.('Введите slug группы');
    if (!groupForm.name.trim()) return onSnack?.('Введите название группы');
    try {
      await api.saveGroup(groupForm);
      setGroupForm(emptyGroup());
      setEditingGroup('');
      await loadGroups();
      onSnack?.('Группа сохранена');
    } catch {
      onSnack?.('Не удалось сохранить группу');
    }
  };
  const editGroup = (g) => {
    setEditingGroup(g.slug);
    setGroupForm({ slug: g.slug, name: g.name, kind: g.kind, image_url: g.image_url || '', sort_order: g.sort_order || 0 });
  };
  const deleteGroup = async (slug) => {
    if (!window.confirm('Удалить группу? Категории останутся без группы.')) return;
    try {
      await api.removeGroup(slug);
      await loadGroups();
      onSnack?.('Группа удалена');
    } catch {
      onSnack?.('Не удалось удалить группу');
    }
  };

  // ---- Categories ----
  const saveCategory = async () => {
    if (!categoryForm.slug.trim()) return onSnack?.('Введите slug категории');
    if (!categoryForm.name.trim()) return onSnack?.('Введите название категории');
    try {
      const resp = await api.saveCategory(categoryForm);
      setCategoryForm(emptyCategory());
      setEditingSlug('');
      await loadCategories();
      onSnack?.(resp?.moderation_pending
        ? 'Категория отправлена на модерацию'
        : 'Категория сохранена');
    } catch {
      onSnack?.('Не удалось сохранить категорию');
    }
  };
  const editCategory = (cat) => {
    setEditingSlug(cat.slug);
    setCategoryForm({
      slug: cat.slug,
      name: cat.name,
      kind: cat.kind,
      description: cat.description || '',
      image_url: cat.image_url || '',
      sort_order: cat.sort_order || 0,
      group_slug: cat.group_slug || '',
    });
  };
  const deleteCategory = async (slug) => {
    if (!window.confirm('Удалить категорию? Товары останутся без категории.')) return;
    try {
      await api.removeCategory(slug);
      await loadCategories();
      if (category === slug) setCategory('');
      onSnack?.('Категория удалена');
    } catch {
      onSnack?.('Не удалось удалить категорию');
    }
  };

  const groupSelectOptions = groups.map((g) => ({ value: g.slug, label: g.name }));

  const buildApprovalMessage = (share) => [
    'Здравствуйте! Я разместил(а) новое объявление и прошу подтвердить его публикацию.',
    '',
    `«${share.title}» (№ ${share.id})`,
    share.url ? `Превью: ${share.url}` : '',
    '',
    'Подтвердите, пожалуйста, в приложении: Профиль → Модерация.',
  ].filter(Boolean).join('\n');

  const sendForApproval = async (share) => {
    const message = buildApprovalMessage(share);
    if (share.url) {
      try {
        await bridge.send('VKWebAppShare', { link: share.url });
        onSnack?.('Ссылка отправлена. Дождитесь подтверждения.');
        return;
      } catch {
        // share cancelled or unavailable -> fall back to copy + chat
      }
    }
    const copied = await copyToClipboard(message);
    onSnack?.(copied
      ? 'Текст заявки скопирован — вставьте его в чат с оператором.'
      : 'Откройте чат с оператором и опишите заявку.');
    try {
      window.open(OPERATOR_CHAT_URL, '_blank', 'noopener,noreferrer');
    } catch {
      bridge.send('VKWebAppOpenWebView', { url: OPERATOR_CHAT_URL }).catch(() => {});
    }
  };

  if (pendingShare) {
    return (
      <Group>
        <Placeholder
          header="Объявление отправлено на модерацию"
          action={
            <ButtonGroup mode="vertical" stretched>
              <Button size="l" mode="primary" before={<Icon24ShareOutline />} onClick={() => sendForApproval(pendingShare)}>
                Отправить заявку оператору
              </Button>
              {pendingShare.url && (
                <Button size="m" mode="secondary" href={pendingShare.url} target="_blank" rel="noopener noreferrer">
                  Открыть превью объявления
                </Button>
              )}
              <Button
                size="m"
                mode="tertiary"
                onClick={async () => {
                  const ok = await copyToClipboard(buildApprovalMessage(pendingShare));
                  onSnack?.(ok ? 'Текст заявки скопирован' : 'Не удалось скопировать');
                }}
              >
                Скопировать текст заявки
              </Button>
              <Button
                size="m"
                mode="tertiary"
                onClick={() => {
                  const share = pendingShare;
                  setPendingShare(null);
                  onCreated?.({ edited: share.edited, pending: true });
                }}
              >
                Готово
              </Button>
            </ButtonGroup>
          }
        >
          Объявление появится в каталоге после подтверждения оператором.
          Нажмите «Отправить заявку оператору» — откроется окно VK «Поделиться»,
          выберите чат с {OPERATOR_VK}, и заявка уйдёт карточкой со ссылкой.
        </Placeholder>
      </Group>
    );
  }

  return (
    <>
      {/* ====== Product form ====== */}
      <Group header={<Header>{isEditing ? 'Редактирование объявления' : 'Новое объявление'}</Header>}>
        {!isAdmin && !isEditing && (
          <Div style={{ color: 'var(--vkui--color_text_secondary)' }}>
            Новое объявление появится в каталоге после подтверждения администратором.
          </Div>
        )}
        <FormItem top="Тип">
          <Select
            value={kind}
            onChange={(e) => {
              const nextKind = e.target.value;
              const nextOptions = categories.filter((c) => c.kind === nextKind || c.kind === 'both');
              setKind(nextKind);
              setCategory(nextOptions[0]?.slug || '');
            }}
            options={[
              { value: 'product', label: 'Товар' },
              { value: 'service', label: 'Услуга' },
            ]}
          />
        </FormItem>
        <FormItem top="Категория">
          <Select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={categoryOptions}
            placeholder="Выберите категорию"
          />
        </FormItem>
        <FormItem top="Заголовок">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Например, Игрушка ручной работы" />
        </FormItem>
        <FormItem top="Цена, ₽">
          <Input type="number" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" />
        </FormItem>
        <FormItem top="Описание">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Расскажите подробнее о товаре или услуге" />
        </FormItem>
        <FormItem top="Фото по ссылке (по одной в строке)">
          <Textarea value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} placeholder="https://example.com/photo.jpg" />
        </FormItem>

        <Div>
          <ButtonGroup mode="horizontal" stretched>
            <File before={<Icon24Camera />} accept="image/*" multiple onChange={(e) => handleUpload(e, 'photo')} disabled={uploading} getRef={photoInput}>
              Добавить фото
            </File>
            <File before={<Icon24VideoOutline />} accept="video/*" multiple onChange={(e) => handleUpload(e, 'video')} disabled={uploading} getRef={videoInput}>
              Добавить видео
            </File>
          </ButtonGroup>
        </Div>

        {photos.length > 0 && (
          <Div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {photos.map((u, i) => (
              <Card key={i} mode="shadow" style={{ width: 88, height: 88, overflow: 'hidden', position: 'relative' }}>
                <img src={u} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                <button onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))} style={delBtnStyle}>×</button>
              </Card>
            ))}
          </Div>
        )}
        {videos.length > 0 && (
          <Div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {videos.map((u, i) => (
              <Card key={i} mode="shadow" style={{ width: 160, padding: 4, position: 'relative' }}>
                <video src={u} style={{ width: '100%' }} controls />
                <button onClick={() => setVideos((p) => p.filter((_, j) => j !== i))} style={delBtnStyle}>×</button>
              </Card>
            ))}
          </Div>
        )}

        <Div>
          <ButtonGroup mode="horizontal" stretched>
            <Button size="l" stretched loading={saving} onClick={submit}>
              {isEditing ? 'Сохранить изменения' : 'Опубликовать'}
            </Button>
            {isEditing && (
              <Button size="l" mode="secondary" onClick={() => onCancelEdit?.()}>
                Отмена
              </Button>
            )}
          </ButtonGroup>
        </Div>
      </Group>

      {/* ====== Category creation (everyone) ====== */}
      {!isEditing && (
        <Group header={<Header>Добавить категорию</Header>}>
          {!isAdmin && (
            <Div style={{ color: 'var(--vkui--color_text_secondary)' }}>
              Новая категория появится после подтверждения администратором.
            </Div>
          )}
          <FormItem top="Группа">
            <Select
              value={categoryForm.group_slug}
              onChange={(e) => setCategoryForm((f) => ({ ...f, group_slug: e.target.value }))}
              options={groupSelectOptions}
              placeholder="Выберите группу"
            />
          </FormItem>
          <FormItem top="Slug (латиницей, например women-bags)">
            <Input value={categoryForm.slug} disabled={Boolean(editingSlug)} onChange={(e) => setCategoryForm((f) => ({ ...f, slug: e.target.value }))} placeholder="new-category" />
          </FormItem>
          <FormItem top="Название категории">
            <Input value={categoryForm.name} onChange={(e) => setCategoryForm((f) => ({ ...f, name: e.target.value }))} placeholder="Например, Сумки" />
          </FormItem>
          <FormItem top="Тип">
            <Select
              value={categoryForm.kind}
              onChange={(e) => setCategoryForm((f) => ({ ...f, kind: e.target.value }))}
              options={[
                { value: 'product', label: 'Товары' },
                { value: 'service', label: 'Услуги' },
                { value: 'both', label: 'Товары и услуги' },
              ]}
            />
          </FormItem>
          <FormItem top="Фото категории (URL)">
            <Input value={categoryForm.image_url} onChange={(e) => setCategoryForm((f) => ({ ...f, image_url: e.target.value }))} placeholder="https://..." />
          </FormItem>
          <FormItem top="Описание">
            <Textarea value={categoryForm.description} onChange={(e) => setCategoryForm((f) => ({ ...f, description: e.target.value }))} placeholder="Кратко опишите категорию" />
          </FormItem>
          <Div>
            <ButtonGroup mode="horizontal" stretched>
              <Button size="l" stretched onClick={saveCategory}>
                {editingSlug ? 'Сохранить изменения' : 'Добавить категорию'}
              </Button>
              {editingSlug && (
                <Button size="l" mode="secondary" onClick={() => { setEditingSlug(''); setCategoryForm(emptyCategory()); }}>
                  Отмена
                </Button>
              )}
            </ButtonGroup>
          </Div>

          {isAdmin && categories.map((cat) => (
            <SimpleCell
              key={cat.slug}
              before={<Avatar src={cat.image_url} size={48} />}
              subtitle={`${cat.products_count || 0} тов. · ${cat.group_slug || 'без группы'}${cat.status !== 'approved' ? ' · ' + cat.status : ''}`}
              after={(
                <ButtonGroup mode="horizontal">
                  <Button size="s" mode="secondary" onClick={() => editCategory(cat)}>Изм.</Button>
                  <Button size="s" mode="secondary" appearance="negative" before={<Icon24DeleteOutline />} onClick={() => deleteCategory(cat.slug)}>Уд.</Button>
                </ButtonGroup>
              )}
            >
              {cat.name}
            </SimpleCell>
          ))}
        </Group>
      )}

      {/* ====== Group management (admin only) ====== */}
      {isAdmin && !isEditing && (
        <Group header={<Header>Группы (только администратор)</Header>}>
          <FormItem top="Slug группы">
            <Input value={groupForm.slug} disabled={Boolean(editingGroup)} onChange={(e) => setGroupForm((f) => ({ ...f, slug: e.target.value }))} placeholder="women / men / kids ..." />
          </FormItem>
          <FormItem top="Название группы">
            <Input value={groupForm.name} onChange={(e) => setGroupForm((f) => ({ ...f, name: e.target.value }))} placeholder="Например, Женские" />
          </FormItem>
          <FormItem top="Тип">
            <Select
              value={groupForm.kind}
              onChange={(e) => setGroupForm((f) => ({ ...f, kind: e.target.value }))}
              options={[
                { value: 'product', label: 'Товары' },
                { value: 'service', label: 'Услуги' },
                { value: 'both', label: 'Товары и услуги' },
              ]}
            />
          </FormItem>
          <FormItem top="Фото группы (URL)">
            <Input value={groupForm.image_url} onChange={(e) => setGroupForm((f) => ({ ...f, image_url: e.target.value }))} placeholder="https://..." />
          </FormItem>
          <Div>
            <ButtonGroup mode="horizontal" stretched>
              <Button size="l" stretched onClick={saveGroup}>
                {editingGroup ? 'Сохранить изменения' : 'Добавить группу'}
              </Button>
              {editingGroup && (
                <Button size="l" mode="secondary" onClick={() => { setEditingGroup(''); setGroupForm(emptyGroup()); }}>
                  Отмена
                </Button>
              )}
            </ButtonGroup>
          </Div>
          {groups.map((g) => (
            <SimpleCell
              key={g.slug}
              before={<Avatar src={g.image_url} size={48} />}
              subtitle={`${g.categories_count || 0} кат. · ${g.products_count || 0} тов.`}
              after={(
                <ButtonGroup mode="horizontal">
                  <Button size="s" mode="secondary" onClick={() => editGroup(g)}>Изм.</Button>
                  <Button size="s" mode="secondary" appearance="negative" before={<Icon24DeleteOutline />} onClick={() => deleteGroup(g.slug)}>Уд.</Button>
                </ButtonGroup>
              )}
            >
              {g.name}
            </SimpleCell>
          ))}
        </Group>
      )}
      <Footer>Поля со звёздочкой обязательны. Объявления других пользователей проходят модерацию.</Footer>
    </>
  );
}

const delBtnStyle = {
  position: 'absolute', top: 4, right: 4,
  background: 'rgba(0,0,0,.6)', color: '#fff',
  border: 0, borderRadius: 999, width: 22, height: 22, cursor: 'pointer',
};

function emptyGroup() {
  return { slug: '', name: '', kind: 'product', image_url: '', sort_order: 0 };
}

function emptyCategory() {
  return { slug: '', name: '', kind: 'product', description: '', image_url: '', sort_order: 0, group_slug: '' };
}
