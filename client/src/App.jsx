import React, { useEffect, useState, useCallback } from 'react';
import bridge from '@vkontakte/vk-bridge';
import {
  SplitLayout, SplitCol, View, Panel, PanelHeader, PanelHeaderBack,
  Epic, Tabbar, TabbarItem, Snackbar, Avatar, Counter,
} from '@vkontakte/vkui';
import {
  Icon28ShoppingCartOutline, Icon28GridLayoutOutline,
  Icon28UserCircleOutline, Icon28AddOutline, Icon28HomeOutline,
} from '@vkontakte/icons';

import Showcase from './panels/Showcase.jsx';
import Catalog from './panels/Catalog.jsx';
import ProductDetail from './panels/ProductDetail.jsx';
import Profile from './panels/Profile.jsx';
import AdminCreate from './panels/AdminCreate.jsx';
import Cart from './panels/Cart.jsx';

import { api, setLaunchParams, setUser as setApiUser } from './api/client.js';
import { addToCart, useCart } from './cart.js';

const OPERATOR_VK_DOMAIN = 'kim_ksenya';
const OPERATOR_CHAT_URL = `https://vk.me/${OPERATOR_VK_DOMAIN}`;
const OPERATOR_PROFILE_URL = `https://vk.com/${OPERATOR_VK_DOMAIN}`;

const DETAIL_PANEL = {
  feed: 'detail',
  catalog: 'cdetail',
  profile: 'pdetail',
};

export default function App() {
  const [activeStory, setActiveStory] = useState('feed');
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [editProduct, setEditProduct] = useState(null);
  const [feedHistory, setFeedHistory] = useState(['list']);
  const [catalogHistory, setCatalogHistory] = useState(['catalog']);
  const [profileHistory, setProfileHistory] = useState(['profile']);
  const [me, setMe] = useState(null);
  const [user, setUser] = useState(null);
  const [popout] = useState(null);
  const [snackbar, setSnackbar] = useState(null);
  const cart = useCart();

  const isAdmin = Boolean(me?.is_admin);

  useEffect(() => {
    const lp = window.location.search.startsWith('?')
      ? window.location.search.slice(1)
      : window.location.search;
    if (lp) setLaunchParams(lp);

    const userPromise = Promise.race([
      bridge.send('VKWebAppGetUserInfo'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2500)),
    ]);

    userPromise
      .then((u) => {
        setUser(u);
        setApiUser(u);
        return api.me().then((meResp) => setMe(meResp)).catch(() => {});
      })
      .catch(() => {
        api.me().then((meResp) => setMe(meResp)).catch(() => {});
      });
  }, []);

  const setHistoryFor = useCallback((story, updater) => {
    if (story === 'feed') setFeedHistory(updater);
    else if (story === 'catalog') setCatalogHistory(updater);
    else if (story === 'profile') setProfileHistory(updater);
  }, []);

  const openProduct = useCallback((id) => {
    setSelectedProduct(id);
    setActiveStory((story) => {
      const target = DETAIL_PANEL[story] ? story : 'feed';
      const panel = DETAIL_PANEL[target];
      setHistoryFor(target, (h) => (h[h.length - 1] === panel ? h : [...h, panel]));
      return target;
    });
  }, [setHistoryFor]);

  const goBack = useCallback((story) => {
    setHistoryFor(story, (h) => (h.length <= 1 ? h : h.slice(0, -1)));
  }, [setHistoryFor]);

  const onStory = useCallback((e) => {
    const story = e.currentTarget.dataset.story;
    setActiveStory(story);
    if (story === 'feed') setFeedHistory(['list']);
    if (story === 'catalog') setCatalogHistory(['catalog']);
    if (story === 'profile') setProfileHistory(['profile']);
    if (story === 'add' && !editProduct) setEditProduct(null);
  }, [editProduct]);

  const showSnack = useCallback((text) => {
    setSnackbar(
      <Snackbar onClose={() => setSnackbar(null)} duration={3200}>
        {text}
      </Snackbar>
    );
  }, []);

  const addProductToCart = useCallback((product) => {
    addToCart(product, 1);
    showSnack(`Добавлено в корзину: ${product.title}`);
  }, [showSnack]);

  const goToCart = useCallback(() => {
    setActiveStory('cart');
  }, []);

  const startEditProduct = useCallback((product) => {
    setEditProduct(product);
    setActiveStory('add');
  }, []);

  const openChat = useCallback((customUrl) => {
    const url = typeof customUrl === 'string' && customUrl.startsWith('http')
      ? customUrl
      : OPERATOR_CHAT_URL;
    const fallbackUrl = OPERATOR_PROFILE_URL;

    let opened = null;
    try {
      opened = window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      opened = null;
    }

    if (opened) return;

    bridge
      .send('VKWebAppOpenWebView', { url })
      .catch(() => bridge.send('VKWebAppOpenWebView', { url: fallbackUrl }))
      .catch(() => {
        try {
          (window.top || window).location.href = url;
        } catch {
          window.location.href = fallbackUrl;
        }
        showSnack(`Откройте чат вручную: vk.me/${OPERATOR_VK_DOMAIN}`);
      });
  }, [showSnack]);

  const handleCheckout = useCallback((order, _messageText, copied) => {
    showSnack(
      copied
        ? `Заказ № ${order.id} оформлен. Текст со ссылкой скопирован — вставьте в чат оператору.`
        : `Заказ № ${order.id} оформлен. Откройте чат с оператором и пришлите ссылку: ${order.public_url}`
    );
    openChat();
  }, [showSnack, openChat]);

  const detailNode = (onBack) => (
    <ProductDetail
      productId={selectedProduct}
      me={me}
      onOpenChat={openChat}
      onAddToCart={addProductToCart}
      onGoToCart={goToCart}
      onEdit={startEditProduct}
      onDeleted={() => { showSnack('Объявление удалено'); onBack(); }}
      onSnack={showSnack}
    />
  );

  const tabbar = (
    <Tabbar>
      <TabbarItem
        onClick={onStory} data-story="feed" selected={activeStory === 'feed'}
        label="Витрина"
      >
        <Icon28HomeOutline />
      </TabbarItem>
      <TabbarItem
        onClick={onStory} data-story="catalog" selected={activeStory === 'catalog'}
        label="Каталог"
      >
        <Icon28GridLayoutOutline />
      </TabbarItem>
      <TabbarItem
        onClick={onStory} data-story="cart" selected={activeStory === 'cart'}
        label="Корзина"
        indicator={cart.count > 0 ? <Counter size="s" mode="prominent">{cart.count}</Counter> : undefined}
      >
        <Icon28ShoppingCartOutline />
      </TabbarItem>
      <TabbarItem
        onClick={onStory} data-story="add" selected={activeStory === 'add'}
        label="Добавить"
      >
        <Icon28AddOutline />
      </TabbarItem>
      <TabbarItem
        onClick={onStory} data-story="profile" selected={activeStory === 'profile'}
        label="Профиль"
      >
        {user?.photo_200
          ? <Avatar size={28} src={user.photo_200} />
          : <Icon28UserCircleOutline />}
      </TabbarItem>
    </Tabbar>
  );

  return (
    <SplitLayout popout={popout}>
      <SplitCol>
        <Epic activeStory={activeStory} tabbar={tabbar}>
          <View
            id="feed"
            activePanel={feedHistory[feedHistory.length - 1]}
            history={feedHistory}
            onSwipeBack={() => goBack('feed')}
          >
            <Panel id="list">
              <PanelHeader>Витрина</PanelHeader>
              <Showcase
                onOpen={openProduct}
                onAddToCart={addProductToCart}
                onGoToCart={goToCart}
                onSnack={showSnack}
              />
            </Panel>
            <Panel id="detail">
              <PanelHeader before={<PanelHeaderBack onClick={() => goBack('feed')} />}>
                Объявление
              </PanelHeader>
              {detailNode(() => goBack('feed'))}
            </Panel>
          </View>

          <View
            id="catalog"
            activePanel={catalogHistory[catalogHistory.length - 1]}
            history={catalogHistory}
            onSwipeBack={() => goBack('catalog')}
          >
            <Panel id="catalog">
              <PanelHeader>Каталог</PanelHeader>
              <Catalog
                onOpen={openProduct}
                onAddToCart={addProductToCart}
                onGoToCart={goToCart}
                onSnack={showSnack}
              />
            </Panel>
            <Panel id="cdetail">
              <PanelHeader before={<PanelHeaderBack onClick={() => goBack('catalog')} />}>
                Объявление
              </PanelHeader>
              {detailNode(() => goBack('catalog'))}
            </Panel>
          </View>

          <View id="cart" activePanel="cart">
            <Panel id="cart">
              <PanelHeader>Корзина</PanelHeader>
              <Cart
                user={user}
                onSnack={showSnack}
                onCheckout={handleCheckout}
                onOpen={(id) => { setActiveStory('feed'); openProduct(id); }}
              />
            </Panel>
          </View>

          <View id="add" activePanel="add">
            <Panel id="add">
              <PanelHeader>{editProduct ? 'Редактирование' : 'Добавить объявление'}</PanelHeader>
              <AdminCreate
                me={me}
                user={user}
                editProduct={editProduct}
                onCreated={(opts) => {
                  setEditProduct(null);
                  showSnack(opts?.pending
                    ? 'Объявление отправлено на модерацию. Появится после подтверждения.'
                    : (opts?.edited ? 'Изменения сохранены' : 'Объявление опубликовано'));
                  setActiveStory('feed');
                  setFeedHistory(['list']);
                }}
                onCancelEdit={() => { setEditProduct(null); setActiveStory('feed'); }}
                onSnack={showSnack}
              />
            </Panel>
          </View>

          <View
            id="profile"
            activePanel={profileHistory[profileHistory.length - 1]}
            history={profileHistory}
            onSwipeBack={() => goBack('profile')}
          >
            <Panel id="profile">
              <PanelHeader>Профиль</PanelHeader>
              <Profile
                user={user}
                me={me}
                isAdmin={isAdmin}
                onOpen={openProduct}
                onEdit={startEditProduct}
                onSnack={showSnack}
              />
            </Panel>
            <Panel id="pdetail">
              <PanelHeader before={<PanelHeaderBack onClick={() => goBack('profile')} />}>
                Объявление
              </PanelHeader>
              {detailNode(() => goBack('profile'))}
            </Panel>
          </View>
        </Epic>
        {snackbar}
      </SplitCol>
    </SplitLayout>
  );
}
