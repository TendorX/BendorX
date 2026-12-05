import { useRef } from 'react';

/** Действия сценария публикации рекламного поста в подключённый Telegram-чат. */
export default function usePromoPostActions({
  api, notify, promoPostCommunity, setPromoPostChats, setPromoPostChatId,
  setPromoPostText, setPromoPostStep, setPromoPostLoading, setPromoPostPublishing,
  setPromoPostResult, setPromoPostOpen,
}) {
  const promoPostRequestIdRef = useRef(0);
  const promoPostPublishingInFlightRef = useRef(false);

  const openPromoPostForCommunity = (community) => {
    if (!community?.id) return;
    promoPostRequestIdRef.current += 1;
    setPromoPostLoading(false);
    setPromoPostPublishing(promoPostPublishingInFlightRef.current);
    setPromoPostOpen(true);
    setPromoPostCommunity({ id: community.id, title: community.title || 'наше сообщество' });
    setPromoPostChats([]);
    setPromoPostChatId('');
    setPromoPostText('');
    setPromoPostResult(null);
    setPromoPostStep('intro');
  };

  const startPromoPost = async () => {
    if (!promoPostCommunity) return;
    const requestId = ++promoPostRequestIdRef.current;
    setPromoPostLoading(true);
    setPromoPostStep('select');
    try {
      const chats = await api('my_connected_communities');
      if (requestId !== promoPostRequestIdRef.current) return;
      const available = Array.isArray(chats) ? chats : [];
      setPromoPostChats(available);
      if (!available.length) notify('Не нашёл подключённых групп или каналов, где ты администратор и бот может публиковать сообщения.');
    } catch (err) {
      if (requestId === promoPostRequestIdRef.current) {
        notify(err.message || 'Не удалось загрузить список Telegram-сообществ.');
      }
    } finally {
      if (requestId === promoPostRequestIdRef.current) setPromoPostLoading(false);
    }
  };

  const choosePromoPostChat = (chat) => {
    setPromoPostChatId(String(chat.chat_id));
    setPromoPostText(`📣 Наше сообщество теперь в каталоге Bendor-X!\\n\\n«${promoPostCommunity?.title || 'Наше сообщество'}» опубликовано на Bendor-X — платформе, где можно находить интересные сообщества в Telegram.\\n\\nПоддержи нас: открой каталог Bendor-X, найди наше сообщество и проголосуй за него. Твой голос поможет нам подняться в рейтинге и стать заметнее для новых участников! 🚀`);
    setPromoPostStep('preview');
  };

  const publishPromoPost = async () => {
    if (!promoPostCommunity?.id || !promoPostChatId || !promoPostText.trim()
      || promoPostPublishingInFlightRef.current) return;
    promoPostPublishingInFlightRef.current = true;
    const requestId = ++promoPostRequestIdRef.current;
    setPromoPostPublishing(true);
    try {
      const result = await api('publish_promo_post', {
        community_id: Number(promoPostCommunity.id),
        chat_id: promoPostChatId,
        text: promoPostText.trim(),
      });
      if (requestId !== promoPostRequestIdRef.current) return;
      setPromoPostResult(result || {});
      setPromoPostStep('done');
    } catch (err) {
      if (requestId === promoPostRequestIdRef.current) {
        notify(err.message || 'Не удалось опубликовать пост.');
      }
    } finally {
      promoPostPublishingInFlightRef.current = false;
      if (requestId === promoPostRequestIdRef.current) setPromoPostPublishing(false);
    }
  };

  return { openPromoPostForCommunity, startPromoPost, choosePromoPostChat, publishPromoPost };
}
