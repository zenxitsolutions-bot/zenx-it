import { useWatch } from 'react-hook-form';

export function useRewardPayment(data, form) {
  const [useRewards, rewards, amount] = useWatch({ control: form.control, name: ['useRewards', 'rewards', 'amount'] });
  const available = (data.rewardBalances ?? []).filter((b) => b.currency === data.currency).reduce((sum, b) => sum + b.availableMinor, 0);
  const limit = Math.min(available, data.remainingMinor);
  const rewardsMinor = useRewards ? Math.round((Number(rewards) || 0) * 100) : 0;
  const cashMinor = Math.round((Number(amount) || 0) * 100);
  const totalMinor = cashMinor + rewardsMinor;
  function toggle(checked) {
    form.setValue('useRewards', checked);
    form.setValue('rewards', checked ? (limit / 100).toFixed(2) : '0');
    if (amount === '') form.setValue('amount', (Math.max(0, data.remainingMinor - (checked ? limit : 0)) / 100).toFixed(2));
  }
  return { useRewards, available, limit, rewardsMinor, cashMinor, totalMinor, remainingMinor: Math.max(0, data.remainingMinor-totalMinor),
    invalid: rewardsMinor > limit || totalMinor > data.remainingMinor, toggle };
}
