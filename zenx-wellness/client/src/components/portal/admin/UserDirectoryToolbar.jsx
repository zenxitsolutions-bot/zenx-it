import { LayoutGrid, List, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const ROLE_TABS = [
  { value: 'all', label: 'All' },
  { value: 'client', label: 'Clients' },
  { value: 'dietitian', label: 'Dietitians' },
  { value: 'admin', label: 'Admins' },
];

export function UserDirectoryToolbar({ maySeeStaff, roleFilter, onRoleChange, search, onSearchChange, view, onViewChange }) {
  return <div className="directory-toolbar">
    <div className="directory-role-filters" role="group" aria-label="Account type">
      {ROLE_TABS.filter((tab) => maySeeStaff || tab.value === 'client').map((tab) => <button key={tab.value} type="button" onClick={() => onRoleChange(tab.value)} aria-pressed={!maySeeStaff || roleFilter === tab.value} className="rounded-full px-3 py-1.5 text-sm font-semibold text-forest/70 transition-colors hover:text-forest">{tab.label}</button>)}
    </div>
    <div className="directory-search"><Search size={18} aria-hidden="true" /><Input aria-label="Search users" placeholder="Search by name..." value={search} onChange={(event) => onSearchChange(event.target.value)} />{search && <button type="button" aria-label="Clear search" onClick={() => onSearchChange('')}><X size={16} aria-hidden="true" /></button>}</div>
    <div className="directory-view-toggle" role="group" aria-label="Account directory view">
      <Button type="button" size="sm" variant={view === 'list' ? 'default' : 'ghost'} aria-pressed={view === 'list'} onClick={() => onViewChange('list')}><List size={16} aria-hidden="true" />List</Button>
      <Button type="button" size="sm" variant={view === 'grid' ? 'default' : 'ghost'} aria-pressed={view === 'grid'} onClick={() => onViewChange('grid')}><LayoutGrid size={16} aria-hidden="true" />Grid</Button>
    </div>
  </div>;
}
