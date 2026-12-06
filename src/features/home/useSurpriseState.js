import { useRef, useState } from 'react';

/** Состояние и ссылки для анимации случайного выбора сообщества. */
export default function useSurpriseState() {
  const [surpriseState, setSurpriseState] = useState({ phase: 'idle', item: null, preview: null });
  const surpriseWindowRef = useRef(null);
  const surpriseWinnerRef = useRef(null);
  const surprisePopupRef = useRef(null);

  return {
    surpriseState,
    setSurpriseState,
    surpriseWindowRef,
    surpriseWinnerRef,
    surprisePopupRef,
  };
}
