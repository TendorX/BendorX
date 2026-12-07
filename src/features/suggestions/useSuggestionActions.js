import { useCallback, useRef } from 'react';

/** Отправка пользовательского предложения по развитию Bendor-X. */
export default function useSuggestionActions({
  api, notify, setTab, suggestionDraft, setSuggestionDraft,
  suggestionSending, setSuggestionSending,
}) {
  const submissionInFlightRef = useRef(false);

  const submitSuggestion = useCallback(async (event) => {
    event.preventDefault();
    const message = suggestionDraft.trim();
    if (!message || suggestionSending || submissionInFlightRef.current) return;
    submissionInFlightRef.current = true;
    setSuggestionSending(true);
    try {
      const result = await api('suggestion_create', { message });
      setSuggestionDraft('');
      notify(`Предложение №${result.id} отправлено. Спасибо за помощь в развитии Bendor-X!`);
      setTab('profile');
    } catch (error) {
      notify(error.message || 'Не удалось отправить предложение. Попробуй ещё раз.');
    } finally {
      submissionInFlightRef.current = false;
      setSuggestionSending(false);
    }
  }, [api, notify, setTab, suggestionDraft, suggestionSending, setSuggestionDraft, setSuggestionSending]);

  return { submitSuggestion };
}
