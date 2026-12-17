import { Link } from 'react-router-dom';
import { ArrowRight, Sprout, Utensils, Activity, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CarePageHero } from '@/components/portal/shared/CarePageHero';

export function ClientDashboardHero({ user, onAddCheckIn }) {
  const base = `/${user.companySlug}/app`;
  return (
    <CarePageHero eyebrow={`GOOD TO SEE YOU, ${user.name.split(' ')[0]}`} title="A little care. A better day." description="Your wellness dashboard — meals, movement and support, all in one place." icon={Sprout}
      action={<Button type="button" onClick={onAddCheckIn}>Add a check-in <ArrowRight size={16} aria-hidden="true" /></Button>}>
      <span className="dashboard-focus-label">MAKE TIME FOR YOU</span>
      <nav className="dashboard-focus-links" aria-label="Your daily care">
        <Link to={`${base}/meals`}><Utensils size={16} aria-hidden="true" /><span>Explore your daily plan</span><ArrowRight size={14} aria-hidden="true" /></Link>
        <Link to={`${base}/progress`}><Activity size={16} aria-hidden="true" /><span>Notice your progress</span><ArrowRight size={14} aria-hidden="true" /></Link>
        <Link to={`${base}/messages`}><MessageCircle size={16} aria-hidden="true" /><span>Connect with your dietitian</span><ArrowRight size={14} aria-hidden="true" /></Link>
      </nav>
    </CarePageHero>
  );
}
