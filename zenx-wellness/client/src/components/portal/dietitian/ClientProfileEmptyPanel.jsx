import { Activity, ArrowRight, CalendarDays, ClipboardList, RefreshCw, Scale, Utensils } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/lib/permissions';

const CONTENT = {
  progress: {
    title: 'Client progress', count: '0 check-ins', icon: Activity,
    heading: 'Their progress starts with the first check-in',
    description: 'Weight, measurements and wellbeing will appear here when this client logs an update.',
    tags: ['Weight trends', 'Body measurements', 'Energy & adherence'],
    steps: ['Client opens My progress', 'Adds their first check-in', 'Review their updates here'],
    guide: 'How progress gets here',
  },
  meals: {
    title: 'Meal plans', count: '0 plans', icon: Utensils,
    heading: 'Build their first weekly plan',
    description: 'Bring meals and activities together in a plan built around this client. Saved plans will appear here.',
    tags: ['Meals & recipes', 'Activity schedule', 'Weekly overview'],
    steps: ['Choose the plan dates', 'Add meals and activities', 'Publish for the client to follow'],
    guide: 'A simple way to get started',
  },
};

export function ClientProfileEmptyPanel({ section, clientId, onRefresh }) {
  const { user } = useAuth();
  const { companySlug } = useParams();
  const content = CONTENT[section];
  const Icon = content.icon;
  const canCreate = section === 'meals' && hasPermission(user, 'diet_plans.edit');
  return <section className="profile-onboarding-panel" aria-label={content.title}>
    <header className="profile-onboarding-header"><div><span className="profile-onboarding-title-icon"><Icon size={19} aria-hidden="true" /></span><h2>{content.title}</h2><span className="profile-onboarding-count">{content.count}</span></div>
      <Button type="button" variant="ghost" size="sm" onClick={onRefresh}><RefreshCw size={14} aria-hidden="true" />Refresh</Button>
    </header>
    <div className="profile-onboarding-body">
      <div className="profile-onboarding-main"><div className="profile-onboarding-art" aria-hidden="true"><span /><Icon size={32} strokeWidth={1.5} /><i>{section === 'progress' ? <Scale size={18} /> : <CalendarDays size={18} />}</i></div>
        <h3>{content.heading}</h3><p>{content.description}</p>
        {canCreate && <Button asChild><Link to={`/${companySlug}/app/plan?${new URLSearchParams({ client: clientId })}`}>Create weekly plan<ArrowRight size={16} aria-hidden="true" /></Link></Button>}
        {section === 'progress' && <span className="profile-onboarding-hint">Check-ins are entered by the client in My progress.</span>}
        {section === 'meals' && !canCreate && <span className="profile-onboarding-hint">A care team member with plan creation access can add the first plan.</span>}
        <div className="profile-onboarding-tags">{content.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
      </div>
      <aside className="profile-onboarding-guide"><span className="profile-guide-icon"><ClipboardList size={20} aria-hidden="true" /></span><h3>{content.guide}</h3><ol>{content.steps.map((step, index) => <li key={step}><span>{index + 1}</span>{step}</li>)}</ol></aside>
    </div>
  </section>;
}
