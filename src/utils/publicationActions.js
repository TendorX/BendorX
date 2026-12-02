export function createPublicationActions({
  api,
  notify,
  setSelectedPublication,
  setPublicationStats,
  setPublicationStatsLoading,
  setTab,
  setEditingPublication,
  setEditDraft,
  setEditImageFile,
  setEditImagePreview,
  editImageFile,
  editDraft,
  supabase,
}) {
  const openPublication = async (item) => {
    setSelectedPublication(item);
    setPublicationStats(null);
    setPublicationStatsLoading(true);
    setTab('publication-detail');
    try {
      const result = await api('community_stats', { id: item.id });
      setPublicationStats(result);
    } catch (err) {
      notify(err.message || 'Не удалось загрузить статистику');
    } finally {
      setPublicationStatsLoading(false);
    }
  };

  const openEditPublication = async (item) => {
    try {
      const detail = await api('community_edit_detail', { id: item.id });
      setEditingPublication(detail);
      setEditDraft({
        title: detail.title || '',
        description: detail.description || '',
        website_url: detail.website_url || '',
        kind: detail.kind || 'channel',
        category_ids: (detail.category_ids || []).map(Number),
        avatar_path: detail.avatar_path || ''
      });
      setEditImageFile(null);
      setEditImagePreview('');
    } catch (err) {
      notify(err.message || 'Не удалось открыть редактор профиля');
    }
  };

  const uploadEditAvatar = async () => {
    if (!editImageFile) return editDraft?.avatar_path || '';
    if (!supabase) throw new Error('Supabase не настроен');
    if (editImageFile.size > 8 * 1024 * 1024) throw new Error('Изображение должно быть меньше 8 МБ');
    const normalized = await new Promise((resolve, reject) => {
      const image = new Image();
      const url = URL.createObjectURL(editImageFile);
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
    if (uploadError) throw new Error('Не удалось загрузить изображение: ' + uploadError.message);
    return signed.path;
  };

  return { openPublication, openEditPublication, uploadEditAvatar };
}
