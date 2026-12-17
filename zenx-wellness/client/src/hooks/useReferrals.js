import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getReferrals, saveReferralSettings } from '@/api/referrals.api';

export function useReferrals() {
  const cache = useQueryClient();
  const query = useQuery({ queryKey: ['referrals'], queryFn: getReferrals, refetchInterval: 30000 });
  const mutation = useMutation({
    mutationFn: ({ values }) => saveReferralSettings(values),
    onSuccess: () => {
      for (const key of ['referrals', 'billing', 'billing-overview']) cache.invalidateQueries({ queryKey: [key] });
      toast.success('Referral details updated');
    },
    onError: (error) => toast.error(error?.response?.data?.error || 'Unable to update referral details'),
  });
  return { ...query, mutation };
}
