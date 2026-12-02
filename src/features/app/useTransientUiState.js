import { useState } from 'react';

/** Временное состояние интерфейса уведомлений и операций с заметками. */
export default function useTransientUiState() {
  const [voteNoticeIds, setVoteNoticeIds] = useState(() => new Set());
  const [notesDeleting, setNotesDeleting] = useState(false);
  return { voteNoticeIds, setVoteNoticeIds, notesDeleting, setNotesDeleting };
}
