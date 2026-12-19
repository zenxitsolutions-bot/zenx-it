import { Search, X, LayoutGrid, List } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function EnquiryWorkspaceToolbar({ view, onViewChange, search, onSearchChange, count, loading }) {
  return <div className="enquiry-workspace-toolbar">
    <div className="directory-search"><Search size={18} aria-hidden="true" /><Input value={search} onChange={(event) => onSearchChange(event.target.value)} aria-label="Search enquiries" placeholder="Search name, email or goal..." />{search && <button type="button" aria-label="Clear enquiry search" onClick={() => onSearchChange('')}><X size={16} aria-hidden="true" /></button>}</div>
    <span className="enquiry-result-count" role="status">{loading ? 'Loading...' : `${count} ${count === 1 ? 'enquiry' : 'enquiries'}`}</span>
    <div role="group" aria-label="Pipeline view"><Button variant={view === 'list' ? 'default' : 'ghost'} aria-pressed={view === 'list'} onClick={() => onViewChange('list')}><List size={16} aria-hidden="true" />List</Button><Button variant={view === 'board' ? 'default' : 'ghost'} aria-pressed={view === 'board'} onClick={() => onViewChange('board')}><LayoutGrid size={16} aria-hidden="true" />Grid</Button></div>
  </div>;
}
