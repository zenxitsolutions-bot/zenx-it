import { prefetchPortalPage } from '@/routes/portalPageModules';
import { NavLink } from 'react-router-dom';
export function SidebarNavItem({item,companySlug,onNavigate,unreadCount=0}) {

  const {to,label,icon:Icon}=item;
  return <NavLink onPointerEnter={() => prefetchPortalPage(to)} onFocus={() => prefetchPortalPage(to)} onTouchStart={() => prefetchPortalPage(to)} to={`/${companySlug}${to}`} onClick={onNavigate} className={({isActive})=>`flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition duration-150 ${isActive?'bg-sidebar-hover text-forest shadow-none':'text-sidebar-text hover:bg-sidebar-hover hover:text-forest'}`}>
    {({isActive})=><><Icon className="size-4 shrink-0" aria-hidden="true" /><span className="truncate">{(label)}</span>{to==='/app/messages' && unreadCount>0 && <span className={`ml-auto grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold ${isActive?'bg-forest/10 text-forest':'bg-sage text-sidebar-text'}`}>{unreadCount>9?'9+':unreadCount}</span>}</>}
  </NavLink>;
}
