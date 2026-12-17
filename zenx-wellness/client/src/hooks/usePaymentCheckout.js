import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createPaymentOrder, verifyPaymentOrder } from '@/api/checkout.api';
import { openPaymentCheckout } from '@/lib/razorpayCheckout';

export function usePaymentCheckout() {
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const pay = async (amountMinor, method) => {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const order = await createPaymentOrder(amountMinor);
      const result = await openPaymentCheckout(order, method);
      if (!result) { setMessage('Checkout closed. If money was debited, refresh shortly before trying again.'); return; }
      const confirmation = await verifyPaymentOrder(result);
      setMessage(confirmation.status === 'test_paid' ? 'Test payment verified. No real money was collected and your bill was not changed.' : confirmation.status === 'paid' ? 'Payment confirmed. Your balance has been updated.'
        : confirmation.status === 'review' ? 'Payment received. Your care team needs to review it because your bill changed. Please do not pay again.'
          : 'Payment confirmation is pending. Refresh shortly; please do not pay again.');
    } catch (error) { setMessage(error.response?.data?.error || error.message || 'Could not open checkout. Please try again.'); }
    finally {
      setBusy(false);
      cache.invalidateQueries({ queryKey: ['billing'] }); cache.invalidateQueries({ queryKey: ['referrals'] });
    }
  };
  return { pay, busy, message };
}
