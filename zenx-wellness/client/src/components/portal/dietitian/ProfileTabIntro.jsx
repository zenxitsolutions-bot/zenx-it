import { UserRound, Activity, Utensils, CalendarDays, NotebookText, Settings2, Wallet } from 'lucide-react';

const SECTIONS = {
  overview: { icon: UserRound, title: 'The person behind the plan', description: 'Client details, membership and their current weekly plan.' },
  progress: { icon: Activity, title: 'See their progress clearly', description: 'Measurements, weight trends and every check-in in one view.' },
  meals: { icon: Utensils, title: 'Plans built around their day', description: 'Open a weekly plan to review meals and activities, or edit it when you have access.' },
  calls: { icon: CalendarDays, title: 'Every conversation, in context', description: 'Review upcoming and past calls, with notes kept beside each appointment.' },
  notes: { icon: NotebookText, title: 'Keep the useful details close', description: 'Shared care notes for the dietitians and admins who open this profile.' },
  settings: { icon: Settings2, title: 'A routine that works for them', description: 'Set the recurring consultation pattern and review generated appointments.' },
  payments: { icon: Wallet, title: 'A clear view of their account', description: 'Review balances, recorded payments and account access.' },
};

export function ProfileTabIntro({ section }) {
  const { icon: Icon, title, description } = SECTIONS[section];
  return <div className="profile-tab-intro"><span><Icon size={22} aria-hidden="true" /></span><div><h2>{title}</h2><p>{description}</p></div></div>;
}
