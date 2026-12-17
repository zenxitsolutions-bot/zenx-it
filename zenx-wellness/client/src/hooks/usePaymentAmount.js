import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getPaymentOptions } from '@/api/checkout.api';
import { useAuth } from './useAuth';

export function usePaymentAmount(data, expanded) {
  const { user } = useAuth();
  const [choice, setChoice] = useState('due');
  const [custom, setCustom] = useState('');
  const amountMinor = choice === 'due' ? data.remainingMinor
    : /^\d+(\.\d{1,2})?$/.test(custom) ? Math.round(Number(custom) * 100) : 0;
  const valid = Number.isSafeInteger(amountMinor) && amountMinor > 0 && amountMinor <= data.remainingMinor;
  const options = useQuery({ queryKey: ['payment-options', user?.companyId, user?.id, amountMinor],
    queryFn: () => getPaymentOptions(amountMinor), enabled: expanded && valid, retry: false });
  return { choice, setChoice, custom, setCustom, amountMinor, valid, options,
    error: !valid ? 'Enter an amount greater than zero and no more than your balance due.' : '' };
}
