import { useQuery } from '@tanstack/react-query';
import { discoverPreview } from '../api/queries';
import { loadMembershipCatalog, membershipSdkAvailable } from './client';

export function useMembershipCatalog(owner: string | undefined) {
  return useQuery({
    queryKey: ['mobile-api', owner ?? '', 'membership-catalog'],
    queryFn: () => loadMembershipCatalog(owner!),
    enabled: !!owner && !discoverPreview && membershipSdkAvailable,
    retry: false,
    staleTime: 60_000,
  });
}
