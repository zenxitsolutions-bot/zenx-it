import { UserRound, Clock3 } from 'lucide-react';
import { UserAvatar } from '@/components/portal/shared/UserAvatar';

export function DietitianMatchPreview({ dietitians = [], value }) {
  const assigned = Boolean(value && value !== 'none');
  const dietitian = dietitians.find((entry) => entry._id === value);
  return <div className="dietitian-match-preview">
    {assigned ? <UserAvatar userId={value} name={dietitian?.name ?? 'Assigned dietitian'} className="size-11" /> : <span className="match-empty-icon"><UserRound size={20} aria-hidden="true" /></span>}
    <div><strong>{assigned ? dietitian?.name ?? 'Assigned dietitian' : 'No dietitian selected'}</strong>
      <p>{assigned ? 'This client’s assigned care professional.' : 'Choose a dietitian above, or leave this client unassigned.'}</p>
      {dietitian?.timezone && <span><Clock3 size={12} aria-hidden="true" />{dietitian.timezone}</span>}
    </div>
  </div>;
}
