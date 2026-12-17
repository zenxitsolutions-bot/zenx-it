import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createGatewayRequest, checkGatewayRequest } from '@/api/checkout.api';

export function useGatewayRequest(amountMinor) {
  const [request, setRequest] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const cache = useQueryClient();
  const current = request?.amountMinor === amountMinor ? request : null;
  const status = useQuery({ queryKey: ['gateway-request', current?.id], enabled: Boolean(current), retry: false,
    queryFn: async () => {
      const result = await checkGatewayRequest(current.id);
      if (['paid', 'test_paid', 'review'].includes(result.status)) {
        cache.invalidateQueries({ queryKey: ['billing'] }); cache.invalidateQueries({ queryKey: ['referrals'] });
      }
      return result;
    }, refetchInterval: (query) => ['paid', 'test_paid', 'review', 'expired'].includes(query.state.data?.status) ? false : 8000,
  });
  const generate = async (kind) => {
    if (busy) return;
    setBusy(true); setError('');
    try { setRequest(await createGatewayRequest(kind, amountMinor)); }
    catch (err) { setError(err.response?.data?.error || 'Could not generate payment request. Please try again.'); }
    finally { setBusy(false); }
  };
  return { request: current, busy, error, generate, status };
}
