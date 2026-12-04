export function createConnectedCommunityActions({
  api,
  notify,
  setConnectedCommunities,
  setConnectedCommunitiesOpen,
  setConnectedCommunitiesLoading,
  setPrivateCommunityChatId,
  setConnectedCommunityChatId,
  telegramPreviewRequestRef,
  setFetchingTelegramInfo,
  setTelegramInfoLoaded,
  setTelegramAvatarLoaded,
  setImageFile,
  setImagePreview,
  setAdd,
  parseTelegramLink,
  addLink,
  addKind,
}) {
  const loadConnectedCommunities = async () => {
    setConnectedCommunitiesLoading(true);
    setConnectedCommunitiesOpen(true);
    try {
      const items = await api('my_connected_communities');
      setConnectedCommunities(Array.isArray(items) ? items : []);
    } catch (err) {
      notify(err.message || 'Не удалось загрузить список сообществ.');
      setConnectedCommunities([]);
    } finally {
      setConnectedCommunitiesLoading(false);
    }
  };

  const selectConnectedCommunity = (item) => {
    if (item?.status !== 'ready') return;
    const isPrivate = !item.username;
    setPrivateCommunityChatId(isPrivate ? String(item.chat_id || '') : '');
    setConnectedCommunityChatId(String(item.chat_id || ''));
    telegramPreviewRequestRef.current += 1;
    setFetchingTelegramInfo(false);
    setTelegramInfoLoaded(false);
    setTelegramAvatarLoaded(false);
    setImageFile(null);
    setImagePreview('');
    setAdd(current => ({
      ...current,
      link: item.username ? 'https://t.me/' + item.username : (item.invite_link || ''),
      title: item.title || current.title,
      description: item.description || '',
      kind: item.kind === 'channel' ? 'channel' : 'group',
    }));
    setConnectedCommunitiesOpen(false);
    notify(isPrivate
      ? (item.invite_link ? 'Группа выбрана. Ссылка-приглашение загружена из Telegram.' : 'Группа выбрана. Вставь её пригласительную ссылку.')
      : 'Сообщество выбрано. Данные Telegram загрузятся автоматически.');
  };

  const fetchTelegramInfo = async (rawLink = addLink) => {
    const username = parseTelegramLink(rawLink);
    if (!username) return notify('Сначала введи корректную публичную ссылку t.me или @username.');
    const requestId = ++telegramPreviewRequestRef.current;
    setFetchingTelegramInfo(true);
    setTelegramInfoLoaded(false);
    setTelegramAvatarLoaded(false);
    try {
      const info = await api('telegram_preview', { username, kind: addKind });
      if (requestId !== telegramPreviewRequestRef.current) return;
      setAdd(current => ({
        ...current,
        title: info.title || current.title,
        description: info.description || current.description,
        kind: info.kind || current.kind,
        link: current.link
      }));
      if (info.avatar_data) {
        const imageBlob = await (await fetch(info.avatar_data)).blob();
        if (requestId !== telegramPreviewRequestRef.current) return;
        const file = new File([imageBlob], 'telegram-avatar.jpg', { type: imageBlob.type || 'image/jpeg' });
        setImageFile(file);
        setImagePreview(info.avatar_data);
        setTelegramAvatarLoaded(true);
      }
      setTelegramInfoLoaded(true);
      notify(info.avatar_data ? 'Данные и фотография загружены. Можешь всё отредактировать.' : 'Данные загружены. Фотографию можно добавить вручную.');
    } catch (err) {
      if (requestId === telegramPreviewRequestRef.current) notify(err.message || 'Не удалось получить информацию из Telegram.');
    } finally {
      if (requestId === telegramPreviewRequestRef.current) setFetchingTelegramInfo(false);
    }
  };

  return { loadConnectedCommunities, selectConnectedCommunity, fetchTelegramInfo };
}
