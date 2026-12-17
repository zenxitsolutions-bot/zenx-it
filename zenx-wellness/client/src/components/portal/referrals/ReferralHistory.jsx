import { referralMoney } from '@/lib/referrals';

export function ReferralHistory({ referrals, client }) {
  return <section className="rounded-card border border-line bg-card p-5 shadow-soft space-y-4">
    <h2 className="text-xl">{client ? 'Your invitations' : 'Referral tracking'}</h2>
    {!referrals.length && <p className="rounded-xl bg-cream p-5 text-muted-foreground">No referrals yet. Submitted invitations will appear here.</p>}
    <p className="text-xs text-muted-foreground">Most recent 200 referrals.{client ? ' Your friends’ contact and payment details stay private.' : ' Rewards use the programme terms saved when the enquiry was submitted.'}</p>
    {referrals.map((r, i) => <article key={r.id} className="rounded-xl border border-line p-4 flex flex-wrap items-center justify-between gap-3">
      <div><p className="font-semibold">{client ? `Invitation ${referrals.length - i}` : `${r.referrerName} → ${r.friendName}`}</p>
        <p className="text-sm text-muted-foreground">{new Date(r.createdAt).toLocaleDateString()} · {r.status}</p>
        {!client && <p className="text-sm text-muted-foreground">Referrer {referralMoney(r.referrerMinor, r.currency)} · New client {referralMoney(r.friendMinor, r.currency)}</p>}
      </div>
    </article>)}
  </section>;
}
