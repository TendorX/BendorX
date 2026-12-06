import { useRef, useState } from 'react';

/** Состояние формы добавления сообщества, подключённых чатов и Telegram-превью. */
export default function useCommunityFormState() {
  const [add, setAdd] = useState({ title: '', link: '', website_url: '', description: '', category_ids: [], kind: 'channel', tags: '', card_theme: 'violet', card_emoji: null });
  const [connectedCommunities, setConnectedCommunities] = useState([]);
  const [connectedCommunitiesOpen, setConnectedCommunitiesOpen] = useState(false);
  const [connectedCommunitiesLoading, setConnectedCommunitiesLoading] = useState(false);
  const [privateCommunityChatId, setPrivateCommunityChatId] = useState('');
  const [connectedCommunityChatId, setConnectedCommunityChatId] = useState('');
  const [addCategoriesOpen, setAddCategoriesOpen] = useState(false);
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [fetchingTelegramInfo, setFetchingTelegramInfo] = useState(false);
  const [telegramInfoLoaded, setTelegramInfoLoaded] = useState(false);
  const [telegramAvatarLoaded, setTelegramAvatarLoaded] = useState(false);
  const telegramPreviewRequestRef = useRef(0);

  return {
    add, setAdd,
    connectedCommunities, setConnectedCommunities,
    connectedCommunitiesOpen, setConnectedCommunitiesOpen,
    connectedCommunitiesLoading, setConnectedCommunitiesLoading,
    privateCommunityChatId, setPrivateCommunityChatId,
    connectedCommunityChatId, setConnectedCommunityChatId,
    addCategoriesOpen, setAddCategoriesOpen,
    showThemePicker, setShowThemePicker,
    imageFile, setImageFile,
    imagePreview, setImagePreview,
    submitting, setSubmitting,
    fetchingTelegramInfo, setFetchingTelegramInfo,
    telegramInfoLoaded, setTelegramInfoLoaded,
    telegramAvatarLoaded, setTelegramAvatarLoaded,
    telegramPreviewRequestRef,
  };
}
