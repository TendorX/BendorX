import { useState } from 'react';

/** Состояние отправки пользовательских предложений по развитию приложения. */
export default function useSuggestionState() {
  const [suggestionDraft, setSuggestionDraft] = useState('');
  const [suggestionSending, setSuggestionSending] = useState(false);
  return { suggestionDraft, setSuggestionDraft, suggestionSending, setSuggestionSending };
}
