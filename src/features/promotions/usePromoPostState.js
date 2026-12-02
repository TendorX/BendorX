import { useState } from 'react';

/** Локальное состояние мастера публикации рекламного поста в Telegram. */
export default function usePromoPostState() {
  const [promoPostCommunity, setPromoPostCommunity] = useState(null);
  const [promoPostOpen, setPromoPostOpen] = useState(false);
  const [promoPostStep, setPromoPostStep] = useState('intro');
  const [promoPostChats, setPromoPostChats] = useState([]);
  const [promoPostChatId, setPromoPostChatId] = useState('');
  const [promoPostText, setPromoPostText] = useState('');
  const [promoPostLoading, setPromoPostLoading] = useState(false);
  const [promoPostPublishing, setPromoPostPublishing] = useState(false);
  const [promoPostResult, setPromoPostResult] = useState(null);

  return {
    promoPostCommunity, setPromoPostCommunity,
    promoPostOpen, setPromoPostOpen,
    promoPostStep, setPromoPostStep,
    promoPostChats, setPromoPostChats,
    promoPostChatId, setPromoPostChatId,
    promoPostText, setPromoPostText,
    promoPostLoading, setPromoPostLoading,
    promoPostPublishing, setPromoPostPublishing,
    promoPostResult, setPromoPostResult,
  };
}
