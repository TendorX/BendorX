import useCommunityActions from '../communities/hooks/useCommunityActions.js';
import useAddCommunityFlow from '../communities/hooks/useAddCommunityFlow.js';

/** Собирает пользовательские действия с сообществами и сценарий их добавления. */
export default function useAppCommunityFeatures({ communityActions, addCommunityFlow }) {
  const community = useCommunityActions(communityActions);
  const add = useAddCommunityFlow(addCommunityFlow);
  return { ...community, ...add };
}
