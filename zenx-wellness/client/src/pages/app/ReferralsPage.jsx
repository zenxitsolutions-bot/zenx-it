import { Gift } from 'lucide-react';
import { CarePageHero } from '@/components/portal/shared/CarePageHero';
import { useAuth } from '@/hooks/useAuth';
import { useReferrals } from '@/hooks/useReferrals';
import { hasPermission } from '@/lib/permissions';
import { InviteFriend } from '@/components/portal/referrals/InviteFriend';
import { ReferralSettings } from '@/components/portal/referrals/ReferralSettings';
import { ReferralHistory } from '@/components/portal/referrals/ReferralHistory';
import { RewardBalances } from '@/components/portal/referrals/RewardBalances';
import { Button } from '@/components/ui/button';

export function ReferralsPage() {
  const { user } = useAuth();
  const { data, isPending, error, refetch, mutation } = useReferrals();
  if (isPending) return <p role="status">Loading referrals…</p>;
  if (error) return <div role="alert"><p>Unable to load referrals.</p><Button onClick={() => refetch()}>Try again</Button></div>;
  const client = user.role === 'client';
  const manage = !client && hasPermission(user, 'referrals.manage');
  return <div className="portal-page w-full min-w-0 space-y-6">
    {client ? <CarePageHero eyebrow="GOOD THINGS GROW TOGETHER" title="Share care. Spread wellbeing." description="Invite a friend to your clinic and earn rewards after their qualifying first payment." icon={Gift}><strong>One invitation. A shared beginning.</strong><p>Your personal invitation keeps referrals connected to your own clinic.</p></CarePageHero> : (<header className="portal-page-heading"><p className="text-sm text-muted-foreground">Grow together</p><h1 className="mt-2 text-3xl sm:text-4xl">{client ? 'Invite a friend' : 'Referrals & rewards'}</h1><p className="mt-2 text-muted-foreground">{client ? 'Share your wellness journey and earn rewards automatically.' : 'Track referrals and automatic reward balances in one place.'}</p></header>)}
    <div className={client ? "referral-client-workspace" : "space-y-6"}>
    {client && <InviteFriend data={data} companySlug={user.companySlug} />}
    {user.role === 'admin' && manage && <ReferralSettings key={JSON.stringify(data.settings)} settings={data.settings} mutation={mutation} />}
    <RewardBalances balances={data.balances} emptyCurrency={client ? data.settings.currency : null} />
    </div>
    <ReferralHistory referrals={data.referrals} client={client} />
  </div>;
}
