import { Mail, UserRound, CalendarDays, Pencil, ArrowUpRight, KeyRound } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { UserAvatar } from '@/components/portal/shared/UserAvatar';
import { ACCOUNT_STATUS_LABEL, ACCOUNT_STATUS_BADGE_VARIANT } from '@/lib/accountStatus';
import { formatCalendarDate } from '@/lib/calendarDate';
import { canEditAccount, canResetAccount } from '@/lib/permissions';

const ROLE_TONE = { client: 'outline', dietitian: 'secondary', admin: 'default' };

export function UserDirectoryCard({ user, viewer, maySeeStaff, dietitianName, onEdit, onView, onReset }) {
  return (
    <article className="user-directory-card">
      <div className="directory-person">
        <UserAvatar userId={user.role === 'client' || user.role === 'dietitian' ? (user._id ?? null) : null} name={user.name} className="size-12 text-forest" />
        <div><h2>{user.name}</h2><div className="directory-badges"><Badge variant={ROLE_TONE[user.role]} className="capitalize">{user.role}</Badge>
          {user.accountStatus && <Badge variant={ACCOUNT_STATUS_BADGE_VARIANT[user.accountStatus]}>{ACCOUNT_STATUS_LABEL[user.accountStatus]}</Badge>}
          {user.mustChangePassword && <Badge variant="outline">Must change password</Badge>}
        </div></div>
      </div>
      <dl className="directory-contact">
        {typeof user.email === 'string' && <div><dt><Mail size={15} aria-hidden="true" /><span>Email</span></dt><dd>{user.email}</dd></div>}
        {user.role === 'client' && <div><dt><UserRound size={15} aria-hidden="true" /><span>Dietitian</span></dt><dd>{user.assignedDietitian ? dietitianName ?? 'Assigned dietitian' : 'Not assigned yet'}</dd></div>}
        {user.role === 'dietitian' && user.joinedOn && <div><dt><CalendarDays size={15} aria-hidden="true" /><span>Joined</span></dt><dd>{formatCalendarDate(user.joinedOn, { day: 'numeric', month: 'short', year: 'numeric' })}</dd></div>}
      </dl>
      {(canResetAccount(viewer, user) || canEditAccount(viewer, user) || (user.role === 'dietitian' && maySeeStaff)) && <div className="directory-actions">
        {canResetAccount(viewer, user) && <Button type="button" variant="ghost" size="sm" onClick={onReset}><KeyRound size={15} aria-hidden="true" />Reset password</Button>}
        {user.role === 'dietitian' && maySeeStaff && <Button type="button" variant="outline" size="sm" onClick={onView}>View profile<ArrowUpRight size={15} aria-hidden="true" /></Button>}
        {canEditAccount(viewer, user) && <Button type="button" variant="outline" size="sm" onClick={onEdit}><Pencil size={15} aria-hidden="true" />Edit details</Button>}
      </div>}
    </article>
  );
}
