import { prefetchPortalPage } from '@/routes/portalPageModules';
import { NavLink, useLocation } from 'react-router-dom';
import { MoreHorizontal } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { portalItemsFor } from '@/lib/portalNav';
const routes = { client: [['overview','Home'],['meals','My plan'],['calls','Calendar'],['payments','Payments']], dietitian: [['overview','Home'],['clients','Clients'],['plan','Planner'],['calls','Calendar']], admin: [['overview','Overview'],['clients','Clients'],['payments','Payments'],['calls','Calendar']] };
export function PhoneNav({ onMore }) {

  const { user } = useAuth(); const { pathname } = useLocation();
  const allowed = portalItemsFor(user);
  const tabs = (routes[user.role] ?? []).flatMap(([route,label]) => { const item = allowed.find((i) => i.to === '/app/'+route); return item ? [{...item,label}] : []; });
  const moreActive = !tabs.some((item) => pathname === '/'+user.companySlug+item.to || pathname.startsWith('/'+user.companySlug+item.to+'/'));
  return <nav aria-label="Mobile navigation" className="phone-bottom-nav"><ul>{tabs.map(({to,label,icon:Icon}) => <li key={to}><NavLink onPointerEnter={() => prefetchPortalPage(to)} onFocus={() => prefetchPortalPage(to)} onTouchStart={() => prefetchPortalPage(to)} to={'/'+user.companySlug+to} className={({isActive}) => isActive ? 'phone-nav-active' : ''}><Icon aria-hidden="true" className="size-5" /><span>{(label)}</span></NavLink></li>)}<li><button type="button" onClick={onMore} aria-label="Open all navigation options" className={moreActive ? 'phone-nav-active' : ''}><MoreHorizontal aria-hidden="true" className="size-5" /><span>{("More")}</span></button></li></ul></nav>;
}
