import { useEffect, useId, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, Users, CalendarRange, MessageCircle, Settings, FileText } from 'lucide-react';
import { groupAdminNav, activeAdminGroup } from '@/lib/adminNavGroups';
import { SidebarNavItem } from './SidebarNavItem';
const icons={overview:LayoutDashboard,clients:Users,payments:FileText,planning:CalendarRange,communication:MessageCircle,administration:Settings};

export function AdminSidebarGroups({items,companySlug,onNavigate,unreadCount}) {

  const {pathname}=useLocation();
  const id=useId();
  const groups=groupAdminNav(items);
  const active=activeAdminGroup(groups,pathname,companySlug);
  const defaultGroup=active ?? groups[0]?.id ?? null;
  const [expanded,setExpanded]=useState(defaultGroup);
  useEffect(()=>{setExpanded(defaultGroup);},[pathname,defaultGroup]);
  return <div className="grid gap-1">
    {groups.map((group)=>{
      if (group.id === 'payments' && group.items.length === 1) return <SidebarNavItem key={group.id} item={group.items[0]} companySlug={companySlug} onNavigate={onNavigate} unreadCount={0} />;
      const open=expanded===group.id;
      const Icon=icons[group.id] ?? Settings;
      const panelId=`${id}-${group.id}`;
      return <section key={group.id}>
        <button type="button" aria-expanded={open} aria-controls={panelId} onClick={()=>setExpanded(open?null:group.id)} className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest ${active===group.id?'bg-sidebar-hover/60 text-forest':'text-sidebar-text hover:bg-sidebar-hover'}`}>
          <Icon className="size-4 shrink-0" aria-hidden="true" /><span>{(group.label)}</span>
          {!open && group.items.some((item)=>item.to==='/app/messages') && unreadCount>0 && <span className="ml-auto rounded-full bg-sage px-1.5 text-[10px] text-forest" aria-label={`${unreadCount} unread messages`}>{unreadCount>9?'9+':unreadCount}</span>}
          <ChevronDown className={`ml-auto size-3.5 shrink-0 transition-transform ${open?'rotate-180':''}`} aria-hidden="true" />
        </button>
        <div id={panelId} hidden={!open} className="my-1 ml-4 border-l border-sidebar-line pl-1">
          {open && group.items.map((item)=><SidebarNavItem key={item.to} item={item} companySlug={companySlug} onNavigate={onNavigate} unreadCount={unreadCount} />)}
        </div>
      </section>;
    })}
  </div>;
}
