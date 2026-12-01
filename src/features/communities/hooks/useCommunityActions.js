import { useCallback } from 'react';

/**
 * Действия пользователя с карточками сообществ.
 * Здесь находятся голосование, избранное и открытие карточки.
 */
export default function useCommunityActions({
  api,
  initData,
  votedIds,
  favoriteIds,
  setMe,
  setVoteNoticeIds,
  setDetails,
  notify,
  reloadEverything,
  loadMe,
}) {
  const changeVote = useCallback(async (id) => {
    try {
      if (!initData) return notify('Войди через Telegram, чтобы голосовать.');

      const voteId = Number(id);
      const removingVote = votedIds.has(voteId);
      await api(removingVote ? 'unvote' : 'vote', { id });

      // Обновляем профиль сразу после успешного ответа API.
      setMe((current) => {
        if (!current) return current;
        const currentVotes = (current.voted || []).map(Number);
        const nextVotes = removingVote
          ? currentVotes.filter((value) => value !== voteId)
          : [...new Set([...currentVotes, voteId])];
        return { ...current, voted: nextVotes };
      });

      if (removingVote) {
        setVoteNoticeIds((current) => {
          const next = new Set(current);
          next.delete(voteId);
          return next;
        });
        notify('Голос отменён');
      } else {
        // Короткое подтверждение показывается только после успешного голосования.
        setVoteNoticeIds((current) => new Set([...current, voteId]));
        window.setTimeout(() => {
          setVoteNoticeIds((current) => {
            const next = new Set(current);
            next.delete(voteId);
            return next;
          });
        }, 1000);
      }

      await reloadEverything();
    } catch (err) {
      notify(err.message);
    }
  }, [initData, votedIds, api, setMe, setVoteNoticeIds, notify, reloadEverything]);

  const changeFavorite = useCallback(async (id) => {
    try {
      await api('fav', { id });
      await loadMe();
      notify(favoriteIds.has(Number(id)) ? 'Удалено из избранного' : 'Добавлено в избранное');
    } catch (err) {
      notify(err.message);
    }
  }, [api, loadMe, favoriteIds, notify]);

  const openCommunity = useCallback((item) => {
    setDetails(item);
    if (!item?.website_url && item?.id && initData) {
      api('community_website', { id: item.id }).then((result) => {
        if (!result?.website_url) return;
        setDetails((current) => current && Number(current.id) === Number(item.id)
          ? { ...current, website_url: result.website_url }
          : current);
      }).catch(() => {});
    }
  }, [setDetails, initData, api]);

  return { changeVote, changeFavorite, openCommunity };
}
