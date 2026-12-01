import useCommunityEditFlow from '../communities/hooks/useCommunityEditFlow.js';

/** Сценарии редактирования опубликованных сообществ и административных правок. */
export default function useAppPublicationFeatures(editFlow) {
  return useCommunityEditFlow(editFlow);
}
