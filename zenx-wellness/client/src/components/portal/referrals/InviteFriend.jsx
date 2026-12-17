import { Copy, Share2, Gift } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { referralMoney, referralShareLink } from '@/lib/referrals';

export function InviteFriend({ data, companySlug }) {
  const link = referralShareLink(companySlug, data.code);
  async function copy(value) {
    try { await navigator.clipboard.writeText(value); toast.success('Copied'); }
    catch { toast.error('Please select and copy the link below'); }
  }
  async function share() {
    if (!navigator.share) return copy(link);
    try { await navigator.share({ title: 'Join my wellness journey', text: 'Explore personalised nutrition and wellbeing support.', url: link }); }
    catch (error) { if (error.name !== 'AbortError') toast.error('Unable to share. You can copy the link instead.'); }
  }
  const s = data.settings;
  return <section className="invite-friend-card rounded-card border border-line bg-sage/40 p-5 sm:p-8 space-y-5">
    <Gift className="h-8 w-8 text-forest" /><h2 className="text-2xl">Wellbeing is better together</h2>
    <p className="text-muted-foreground">{s.enabled ? `Invite a friend. You can earn ${referralMoney(s.referrerMinor, s.currency)} and your friend can earn ${referralMoney(s.friendMinor, s.currency)} in plan credits.` : 'Invitations are currently paused by your clinic. Your existing referrals and credits are shown below.'}</p>
    <p className="text-sm text-muted-foreground">For new clients only. After your friend's qualifying first payment is recorded, rewards are added automatically to both accounts. No approval needed. Rewards stay in your account balance and are not cash payouts.</p>
    {s.enabled && <p className="text-sm text-muted-foreground">Minimum first payment: {referralMoney(s.minimumMinor, s.currency)}.</p>}
    {s.enabled && <>
      <div className="flex flex-wrap items-center gap-3"><span className="rounded-xl border border-line bg-card px-4 py-3 font-mono tracking-wide break-all">{data.code}</span><Button variant="outline" onClick={() => copy(data.code)}><Copy className="mr-2 h-4 w-4" />Copy code</Button></div>
      <label className="block text-sm">Your invitation link<input readOnly value={link} onFocus={(e) => e.target.select()} className="mt-2 w-full min-w-0 rounded-xl border border-line bg-card p-3 text-sm" /></label>
      <div className="flex flex-wrap gap-3"><Button onClick={share}><Share2 className="mr-2 h-4 w-4" />Share invitation</Button><Button variant="outline" onClick={() => copy(link)}>Copy link</Button></div>
    </>}
  </section>;
}
