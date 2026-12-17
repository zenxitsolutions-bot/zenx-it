import { Search, X } from 'lucide-react';

export function NavigationSearch({ value, onChange }) {

  return <div className="navigation-search">
    <Search className="size-4 shrink-0" aria-hidden="true" />
    <input type="search" aria-label="Find a page in the menu" placeholder={('Find a page…')} value={value} onChange={(e) => onChange(e.target.value)} />
    {value && <button type="button" onClick={() => onChange('')} aria-label="Clear menu search"><X className="size-3.5" /></button>}
  </div>;
}
