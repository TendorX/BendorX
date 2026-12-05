import useCommunityFormState from '../communities/hooks/useCommunityFormState.js';
import usePromoPostState from '../promotions/usePromoPostState.js';
import useAdminWorkspaceState from '../admin/useAdminWorkspaceState.js';
import useSurpriseState from '../home/useSurpriseState.js';
import useTransientUiState from './useTransientUiState.js';
import useSuggestionState from '../suggestions/useSuggestionState.js';

/** Объединяет состояние пользовательских сценариев и рабочего пространства. */
export default function useAppWorkflowState() {
  return {
    ...useCommunityFormState(),
    ...usePromoPostState(),
    ...useAdminWorkspaceState(),
    ...useSurpriseState(),
    ...useTransientUiState(),
    ...useSuggestionState(),
  };
}
