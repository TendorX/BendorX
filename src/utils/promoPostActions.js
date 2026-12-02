export function createPromoPostActions({
  api,
  promoPostCommunity,
  promoPostChatId,
  promoPostText,
  setPromoPostLoading,
  setPromoPostStep,
  setPromoPostChats,
  notify,
  setPromoPostChatId,
  setPromoPostText,
  setPromoPostResult,
  setPromoPostPublishing,
}) {
  const startPromoPost = async () => {
    if (!promoPostCommunity) return;
    setPromoPostLoading(true);
    setPromoPostStep('select');
    try {
      const chats = await api('my_connected_communities');
      const available = Array.isArray(chats) ? chats : [];
      setPromoPostChats(available);
      if (!available.length) notify('Не нашёл подключённых групп или каналов, где ты администратор и бот может публиковать сообщения.');
    } catch (err) {
      notify(err.message || 'Не удалось загрузить список Telegram-сообществ.');
    } finally {
      setPromoPostLoading(false);
    }
  };

  const choosePromoPostChat = (chat) => {
    setPromoPostChatId(String(chat.chat_id));
    setPromoPostText(`📣 Наше сообщество теперь в каталоге Bendor-X!\n\n«${promoPostCommunity?.title || 'Наше сообщество'}» опубликовано на Bendor-X — платформе, где можно находить интересные сообщества в Telegram.\n\nПоддержи нас: открой каталог Bendor-X, найди наше сообщество и проголосуй за него. Твой голос поможет нам подняться в рейтинге и стать заметнее для новых участников! 🚀`);
    setPromoPostStep('preview');
  };

  const publishPromoPost = async () => {
    if (!promoPostCommunity?.id || !promoPostChatId || !promoPostText.trim()) return;
    setPromoPostPublishing(true);
    try {
      const result = await api('publish_promo_post', {
        community_id: Number(promoPostCommunity.id),
        chat_id: promoPostChatId,
        text: promoPostText.trim(),
      });
      setPromoPostResult(result || {});
      setPromoPostStep('done');
    } catch (err) {
      notify(err.message || 'Не удалось опубликовать пост.');
    } finally {
      setPromoPostPublishing(false);
    }
  };

  return { startPromoPost, choosePromoPostChat, publishPromoPost };
}
