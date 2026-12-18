import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { createMealSwapReview, reviewedSwapPayload } from '@/lib/mealSwapReview';
import { useResolveMealSwap } from './usePlans';

export function useMealSwapReview({ clientName, selectionKey }) {
  const [review, setReview] = useState(null);
  const resolve = useResolveMealSwap();
  useEffect(() => { setReview(null); }, [selectionKey]);
  const open = useCallback((plan, meal, options) => {
    const next = createMealSwapReview(plan, meal, { clientName, ...options });
    if (next) setReview(next);
    else toast.info('This request changed. Refresh the plan before reviewing it.');
  }, [clientName]);
  function close() { if (!resolve.isPending) setReview(null); }
  async function submit(values) {
    if (!review || resolve.isPending) return;
    try {
      await resolve.mutateAsync(reviewedSwapPayload(review, values));
      review.onAssigned?.();
      setReview(null);
      toast.success('Meal replaced for this client. Their swap notification has been queued.');
    } catch (error) {
      if (error.response?.status === 409) setReview(null);
      toast.error(error.response?.data?.error || error.message || 'Could not replace this meal. Your choice is still here.');
    }
  }
  return { review, open, close, submit, busy: resolve.isPending };
}
