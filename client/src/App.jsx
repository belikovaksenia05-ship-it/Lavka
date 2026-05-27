import React, { useEffect, useState, useCallback } from 'react';
import bridge from '@vkontakte/vk-bridge';
import {
  SplitLayout, SplitCol, View, Panel, PanelHeader, PanelHeaderBack,
  Epic, Tabbar, TabbarItem, ScreenSpinner, Snackbar, Avatar,
} from '@vkontakte/vkui';
import {
  Icon28ShoppingCartOutline, Icon28FavoriteOutline,
  Icon28UserCircleOutline, Icon28AddOutline,
} from '@vkontakte/icons';

import Showcase from './panels/Showcase.jsx';
import ProductDetail from './panels/ProductDetail.jsx';
import Favorites from './panels/Favorites.jsx';
import Profile from './panels/Profile.jsx';
import AdminCreate from './panels/AdminCreate.jsx';

import { api, setLaunchParams, setUser as setApiUser } from './api/client.js';

export default function App() {
  const [activeStory, setActiveStory] = useState('feed');
  const [activePanel, setActivePanel] = useState('list');
  const [history, setHistory] = useState(['list']);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [me, setMe] = useState(null);
  const [user, setUser] = useState(null);
  const [popout, setPopout] = useState(<ScreenSpinner state="loading" />);
  const [snackbar, setSnackbar] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        try {
          const u = await bridge.send('VKWebAppGetUserInfo');
          setUser(u);
          setApiUser(u);
        } catch {
          /* not in VK */
        }
        const lp = window.location.search.startsWith('?')
          ? window.location.search.slice(1)
          : window.location.search;
        if (lp) setLaunchParams(lp);

        const meResp = await api.me().catch(() => null);
        setMe(meResp);
      } finally {
        setPopout(null);
      }
    })();
  }, []);

  const go = useCallback((panel, productId = null) => {
    setSelectedProduct(productId);
    setActivePanel(panel);
    setHistory((h) => [...h, panel]);
  }, []);

  const goBack = useCallback(() => {
    setHistory((h) => {
      if (h.length <= 1) return h;
      const next = h.slice(0, -1);
      setActivePanel(next[next.length - 1]);
      return next;
    });
  }, []);

  const onStory = useCallback((e) => {
    const story = e.currentTarget.dataset.story;
    setActiveStory(story);
    if (story === 'feed') { setActivePanel('list'); setHistory(['list']); }
    if (story === 'favorites') { setActivePanel('favs'); setHistory(['favs']); }
    if (story === 'profile') { setActivePanel('profile'); setHistory(['profile']); }
    if (story === 'add') { setActivePanel('add'); setHistory(['add']); }
  }, []);

  const showSnack = useCallback((text) => {
    setSnackbar(
      <Snackbar onClose={() => setSnackbar(null)} duration={2200}>
        {text}
      </Snackbar>
    );
  }, []);

  const openChat = useCallback(async (vkId) => {
    if (!vkId) {
      showSnack('У этого объявления не указан контакт продавца');
      return;
    }
    try {
      await bridge.send('VKWebAppOpenWebView', { url: `https://vk.com/write${vkId}` });
    } catch {
      window.open(`https://vk.com/write${vkId}`, '_blank');
    }
  }, [showSnack]);

  const tabbar = (
    <Tabbar>
      <TabbarItem
        onClick={onStory} data-story="feed" selected={activeStory === 'feed'}
        text="Витрина"
      >
        <Icon28ShoppingCartOutline />
      </TabbarItem>
      <TabbarItem
        onClick={onStory} data-story="favorites" selected={activeStory === 'favorites'}
        text="Избранное"
      >
        <Icon28FavoriteOutline />
      </TabbarItem>
      <TabbarItem
        onClick={onStory} data-story="add" selected={activeStory === 'add'}
        text="Добавить"
      >
        <Icon28AddOutline />
      </TabbarItem>
      <TabbarItem
        onClick={onStory} data-story="profile" selected={activeStory === 'profile'}
        text="Профиль"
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
          <View id="feed" activePanel={activePanel === 'detail' ? 'detail' : 'list'} history={history} onSwipeBack={goBack}>
            <Panel id="list">
              <PanelHeader>Витрина</PanelHeader>
              <Showcase
                onOpen={(id) => go('detail', id)}
                onSnack={showSnack}
              />
            </Panel>
            <Panel id="detail">
              <PanelHeader before={<PanelHeaderBack onClick={goBack} />}>
                Объявление
              </PanelHeader>
              <ProductDetail
                productId={selectedProduct}
                onOpenChat={openChat}
                onSnack={showSnack}
              />
            </Panel>
          </View>

          <View id="favorites" activePanel="favs">
            <Panel id="favs">
              <PanelHeader>Избранное</PanelHeader>
              <Favorites onOpen={(id) => { setActiveStory('feed'); go('detail', id); }} />
            </Panel>
          </View>

          <View id="add" activePanel="add">
            <Panel id="add">
              <PanelHeader>Добавить объявление</PanelHeader>
              <AdminCreate
                me={me}
                user={user}
                onCreated={() => {
                  showSnack('Объявление опубликовано');
                  setActiveStory('feed');
                  setActivePanel('list');
                  setHistory(['list']);
                }}
                onSnack={showSnack}
              />
            </Panel>
          </View>

          <View id="profile" activePanel="profile">
            <Panel id="profile">
              <PanelHeader>Профиль</PanelHeader>
              <Profile user={user} me={me} />
            </Panel>
          </View>
        </Epic>
        {snackbar}
      </SplitCol>
    </SplitLayout>
  );
}
