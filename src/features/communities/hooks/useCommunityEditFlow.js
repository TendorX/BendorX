import { useRef } from 'react';

/** Редактирование опубликованного сообщества и административное изменение профиля. */
export default function useCommunityEditFlow({
  api, notify, supabase, editingPublication, editDraft, editImageFile, adminEditReason,
  selectedPublication, setEditingPublication, setEditDraft, setEditImageFile,
  setEditImagePreview, setEditSubmitting, setAdminEditReason, setDetails,
  setSelectedPublication, reloadEverything,
}) {
  const editDetailRequestIdRef = useRef(0);
  const submitCommunityEditInFlightRef = useRef(false);

  const openAdminEdit = (item) => {
    editDetailRequestIdRef.current += 1;
    setDetails(null);
    setAdminEditReason('');
    setEditingPublication({ ...item, is_admin_edit: true });
    setEditDraft({
      title: item.title || '',
      description: item.description || '',
      website_url: item.website_url || '',
      kind: item.kind || 'channel',
      category_ids: (item.category_ids || (item.category_id ? [item.category_id] : [])).map(Number),
      avatar_path: item.avatar_path || ''
    });
    setEditImageFile(null);
    setEditImagePreview('');
  };

  const openEditPublication = async (item) => {
    const requestId = ++editDetailRequestIdRef.current;
    try {
      const detail = await api('community_edit_detail', { id: item.id });
      if (requestId !== editDetailRequestIdRef.current) return;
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
      if (requestId === editDetailRequestIdRef.current) {
        notify(err.message || 'Не удалось открыть редактор профиля');
      }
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

  const submitCommunityEdit = async (event) => {
    event.preventDefault();
    if (!editingPublication || !editDraft || submitCommunityEditInFlightRef.current) return;
    if (editDraft.title.trim().length < 2) return notify('Название должно содержать минимум 2 символа.');
    if (editDraft.description.trim().length > 500) return notify('Описание слишком длинное.');
    if (!editDraft.category_ids.length || editDraft.category_ids.length > 3) return notify('Выбери от 1 до 3 категорий.');
    if (editingPublication.is_admin_edit && adminEditReason.trim().length < 3) return notify('Укажи причину административного изменения (минимум 3 символа).');
    const submittedPublication = editingPublication;
    const editorRequestId = editDetailRequestIdRef.current;
    submitCommunityEditInFlightRef.current = true;
    setEditSubmitting(true);
    try {
      const avatarPath = await uploadEditAvatar();
      if (editingPublication.is_admin_edit) {
        await api('admin_edit_community', {
          id: editingPublication.id,
          title: editDraft.title.trim(),
          description: editDraft.description.trim(),
          website_url: editDraft.website_url.trim(),
          kind: editDraft.kind,
          categories: editDraft.category_ids,
          avatar_path: avatarPath,
          reason: adminEditReason.trim()
        });
      } else {
        await api('submit_edit', {
          id: editingPublication.id,
          title: editDraft.title.trim(),
          description: editDraft.description.trim(),
          website_url: editDraft.website_url.trim(),
          kind: editDraft.kind,
          categories: editDraft.category_ids,
          avatar_path: avatarPath
        });
      }
      const editorIsUnchanged = editorRequestId === editDetailRequestIdRef.current;
      if (editorIsUnchanged) {
        setEditingPublication(null);
        setEditDraft(null);
        setEditImageFile(null);
        setEditImagePreview('');
      }
      await reloadEverything();
      setSelectedPublication(current => (
        current && Number(current.id) === Number(submittedPublication.id)
          ? { ...current, edit_status: 'pending' }
          : current
      ));
      if (submittedPublication.is_admin_edit) {
        if (editorIsUnchanged) {
          setAdminEditReason('');
          setDetails(null);
        }
        notify('Профиль сообщества обновлён. Отчёт отправлен в админскую группу.');
      } else {
        notify('Изменения отправлены на модерацию. Текущий профиль пока остаётся опубликованным.');
      }
    } catch (err) {
      notify(err.message || 'Не удалось отправить изменения');
    } finally {
      submitCommunityEditInFlightRef.current = false;
      setEditSubmitting(false);
    }
  };

  return { openAdminEdit, openEditPublication, uploadEditAvatar, submitCommunityEdit };
}
