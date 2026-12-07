import { useEffect, useRef } from 'react';
import { parseTelegramLink } from '../../../utils/telegram.js';

/** Полный сценарий добавления сообщества: Telegram-превью, загрузка фото и отправка заявки. */
export default function useAddCommunityFlow({
  api, notify, supabase, add, setAdd, imageFile, setImageFile, setImagePreview,
  privateCommunityChatId, setPrivateCommunityChatId, connectedCommunityChatId,
  setConnectedCommunityChatId, setAddCategoriesOpen, setSubmitting, reloadEverything,
  setTab, setPromoPostCommunity, setPromoPostChats, setPromoPostChatId,
  setPromoPostText, setPromoPostResult, setPromoPostStep, setPromoPostOpen,
  telegramPreviewRequestRef, setFetchingTelegramInfo, setTelegramInfoLoaded,
  setTelegramAvatarLoaded, setConnectedCommunitiesLoading, setConnectedCommunitiesOpen,
  setConnectedCommunities,
}) {
  const connectedCommunitiesRequestIdRef = useRef(0);
  const submitCommunityInFlightRef = useRef(false);

  const uploadAvatar = async () => {
    if (!imageFile) return '';
    if (!supabase) throw new Error('Supabase не настроен');
    if (imageFile.size > 8 * 1024 * 1024) throw new Error('Изображение должно быть меньше 8 МБ');
    const normalized = await new Promise((resolve, reject) => {
      const image = new Image();
      const url = URL.createObjectURL(imageFile);
      image.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Не удалось обработать изображение')), 'image/jpeg', 0.86);
      };
      image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Не удалось прочитать изображение')); };
      image.src = url;
    });
    const signed = await api('upload_url');
    const { error: uploadError } = await supabase.storage.from('community-media').uploadToSignedUrl(
      signed.path, signed.token, normalized, { contentType: 'image/jpeg' }
    );
    if (uploadError) throw new Error(`Не удалось загрузить изображение: ${uploadError.message}`);
    return signed.path;
  };

  const loadConnectedCommunities = async () => {
    const requestId = ++connectedCommunitiesRequestIdRef.current;
    setConnectedCommunitiesLoading(true);
    setConnectedCommunitiesOpen(true);
    try {
      const items = await api('my_connected_communities');
      if (requestId !== connectedCommunitiesRequestIdRef.current) return;
      setConnectedCommunities(Array.isArray(items) ? items : []);
    } catch (err) {
      if (requestId !== connectedCommunitiesRequestIdRef.current) return;
      notify(err.message || 'Не удалось загрузить список сообществ.');
      setConnectedCommunities([]);
    } finally {
      if (requestId === connectedCommunitiesRequestIdRef.current) {
        setConnectedCommunitiesLoading(false);
      }
    }
  };

  const selectConnectedCommunity = (item) => {
    if (item?.status !== 'ready') return;
    connectedCommunitiesRequestIdRef.current += 1;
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

  const fetchTelegramInfo = async (rawLink = add.link) => {
    const username = parseTelegramLink(rawLink);
    if (!username) return notify('Сначала введи корректную публичную ссылку t.me или @username.');
    const requestId = ++telegramPreviewRequestRef.current;
    setFetchingTelegramInfo(true);
    setTelegramInfoLoaded(false);
    setTelegramAvatarLoaded(false);
    try {
      if (add.kind === 'bot' && !/bot$/i.test(username)) throw new Error('Username Telegram-бота должен заканчиваться на bot.');
      const info = await api('telegram_preview', { username, kind: add.kind === 'bot' ? 'bot' : undefined });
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

  useEffect(() => {
    const username = parseTelegramLink(add.link);
    if (!username) return undefined;
    const timer = window.setTimeout(() => fetchTelegramInfo(add.link), 650);
    return () => window.clearTimeout(timer);
  }, [add.link, add.kind]);

  const submitCommunity = async (event) => {
    event.preventDefault();
    if (submitCommunityInFlightRef.current) return;
    const username = parseTelegramLink(add.link);
    const isPrivateInvite = !username && Boolean(privateCommunityChatId) && /^(?:https?:\/\/)?(?:www\\.)?(?:t\\.me|telegram\\.me)\/(?:\\+[a-zA-Z0-9_-]+|joinchat\/[a-zA-Z0-9_-]+)\/?$/i.test(String(add.link || '').trim());
    if (add.kind === 'bot' && username && !/bot$/i.test(username)) return notify('Username Telegram-бота должен заканчиваться на bot.');
    if (add.kind === 'bot' && !username) return notify('Для бота укажи публичный username Telegram.');
    if (!username && !isPrivateInvite) return notify(privateCommunityChatId ? 'Вставь действующую пригласительную ссылку t.me/+… для закрытой группы.' : 'Укажи корректную публичную ссылку t.me или @username.');
    const submitUsername = username || ('priv_' + String(privateCommunityChatId).replace(/\D/g, '').slice(-20));
    if (add.title.trim().length < 2) return notify('Название должно содержать минимум 2 символа.');
    if (!add.category_ids.length || add.category_ids.length > 3) return notify('Выбери от 1 до 3 категорий.');
    if (add.description.trim().length > 500) return notify('Описание слишком длинное.');
    submitCommunityInFlightRef.current = true;
    setSubmitting(true);
    try {
      const avatar = await uploadAvatar();
      const submission = await api('submit', {
        username: submitUsername, link: add.link.trim(), website_url: add.website_url.trim(), private_chat_id: isPrivateInvite ? privateCommunityChatId : null, connected_chat_id: connectedCommunityChatId || (isPrivateInvite ? privateCommunityChatId : null), title: add.title.trim(), description: add.description.trim(),
        categories: add.category_ids.map(Number), kind: add.kind, card_theme: add.card_theme, card_emoji: null,
        tags: add.tags.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 5).join(','), avatar
      });
      setAdd({ title: '', link: '', website_url: '', description: '', category_ids: [], kind: 'channel', tags: '', card_theme: 'violet', card_emoji: null });
      setPrivateCommunityChatId('');
      setConnectedCommunityChatId('');
      setAddCategoriesOpen(false);
      setImageFile(null); setImagePreview(''); setTelegramInfoLoaded(false); setTelegramAvatarLoaded(false);
      await reloadEverything(); setTab('profile-publications');
      const ownerVerificationNotice = submission?.owner_verified
        ? ' Владелец автоматически подтверждён через Telegram.'
        : connectedCommunityChatId
          ? ' Telegram не подтвердил ссылку сообщества, поэтому отметка владельца осталась выключена.'
          : '';
      if (submission?.status === 'approved') {
        setPromoPostCommunity({ id: submission.id, title: add.title.trim() });
        setPromoPostChats([]);
        setPromoPostChatId('');
        setPromoPostText('');
        setPromoPostResult(null);
        setPromoPostStep('intro');
        setPromoPostOpen(true);
        notify('Сообщество опубликовано. Можно сразу рассказать о нём подписчикам!' + ownerVerificationNotice);
      } else {
        notify('Заявка отправлена на модерацию. Создать рекламный пост можно будет после публикации сообщества.' + ownerVerificationNotice);
      }
    } catch (err) { notify(err.message); }
    finally { submitCommunityInFlightRef.current = false; setSubmitting(false); }
  };

  return { loadConnectedCommunities, selectConnectedCommunity, fetchTelegramInfo, submitCommunity };
}
