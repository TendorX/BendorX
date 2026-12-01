import { useState } from 'react';

/** Состояние открытой карточки сообщества и её подробностей. */
export default function useCommunityDetailsState() {
  const [details, setDetails] = useState(null);
  return { details, setDetails };
}
