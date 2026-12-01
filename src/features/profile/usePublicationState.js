import { useState } from 'react';

/** Состояние аналитики и редактирования публикаций пользователя. */
export default function usePublicationState() {
  const [selectedPublication, setSelectedPublication] = useState(null);
  const [publicationStats, setPublicationStats] = useState(null);
  const [publicationStatsLoading, setPublicationStatsLoading] = useState(false);
  const [editingPublication, setEditingPublication] = useState(null);
  const [editDraft, setEditDraft] = useState(null);
  const [editImageFile, setEditImageFile] = useState(null);
  const [editImagePreview, setEditImagePreview] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);

  return {
    selectedPublication, setSelectedPublication,
    publicationStats, setPublicationStats,
    publicationStatsLoading, setPublicationStatsLoading,
    editingPublication, setEditingPublication,
    editDraft, setEditDraft,
    editImageFile, setEditImageFile,
    editImagePreview, setEditImagePreview,
    editSubmitting, setEditSubmitting,
  };
}
