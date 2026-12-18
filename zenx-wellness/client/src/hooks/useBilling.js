import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { getBilling, saveBilling, getBillingOverview } from '@/api/billing.api';
import { useAuth } from './useAuth';
export function useBilling(clientId) {
  const { user, updateUser } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['billing', clientId ?? 'me'], queryFn: () => getBilling(clientId), refetchInterval: 30000 });
  useEffect(() => {
    if (!clientId && user?.role === 'client' && query.data && Boolean(user.billingRestricted) !== query.data.restricted) updateUser({ ...user, billingRestricted: query.data.restricted });
  }, [clientId, user, query.data, updateUser]);
  const mutation = useMutation({ mutationFn: (values) => saveBilling({ clientId, ...values }),
    onSuccess: (data) => { queryClient.setQueryData(['billing', clientId ?? 'me'], data); queryClient.invalidateQueries({ queryKey: ['billing-overview'] }); queryClient.invalidateQueries({ queryKey: ['referrals'] }); toast.success('Payment details saved'); },
    onError: (error) => toast.error(error.response?.data?.error ?? 'Could not save payment details'),
  });
  return { ...query, save: mutation.mutateAsync, saving: mutation.isPending };
}
export function useBillingOverview(params = {}) {
  return useQuery({ queryKey: ['billing-overview',params], queryFn: () => getBillingOverview(params), refetchInterval: 30000,
    enabled: !params.from || !params.to || params.from <= params.to });
}
