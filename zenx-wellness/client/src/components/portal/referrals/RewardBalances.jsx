import { Gift } from 'lucide-react';
import { referralMoney } from '@/lib/referrals';

export function RewardBalances({ balances = [], emptyCurrency }) {

  return <section className="rounded-card border border-line bg-card p-5 shadow-soft space-y-4">
    <div className="flex items-center gap-3"><Gift className="size-5 text-forest" /><h2 className="text-xl">{("Rewards balance")}</h2></div>
    <p className="text-sm text-muted-foreground">Rewards are added automatically after a qualifying first payment. Your available rewards stay in your account.</p>
    {!balances.length && (emptyCurrency ? <div className="rounded-xl bg-sage/40 p-5"><p className="text-sm text-muted-foreground">{("Available rewards")}</p><strong className="text-3xl text-forest">{referralMoney(0, emptyCurrency)}</strong><p className="mt-2 text-sm text-muted-foreground">Invite a friend to start earning.</p></div> : <p className="rounded-xl bg-cream p-5 text-muted-foreground">No rewards earned yet.</p>)}
    {balances.map((b) => <div key={`${b.clientId}-${b.currency}`} className="rounded-xl border border-line bg-sage/20 p-5 space-y-2">
      {b.name && <p className="font-semibold">{b.name}</p>}
      <p className="text-sm text-muted-foreground">{("Available rewards")}</p><strong className="block text-3xl text-forest">{referralMoney(b.availableMinor, b.currency)}</strong>
      <p className="text-sm text-muted-foreground">Earned {referralMoney(b.earnedMinor, b.currency)} · Used {referralMoney(b.usedMinor, b.currency)}</p>
      {b.heldMinor > 0 && <p className="text-sm text-muted-foreground">{referralMoney(b.heldMinor, b.currency)} on hold. Contact your care team for help.</p>}
    </div>)}
  </section>;
}
