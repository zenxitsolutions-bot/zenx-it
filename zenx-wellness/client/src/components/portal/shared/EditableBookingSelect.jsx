import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Input } from '@/components/ui/input';

// Delay pointer opening briefly so a double-click edits rather than opening a native popup.
export function EditableBookingSelect({ id, label, value, options, placeholder, onChange, inputProps, disabled }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const timer = useRef(null);
  const root = useRef(null);
  const input = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { if (editing) input.current?.focus(); }, [editing]);
  useEffect(() => {
    if (!open) return;
    const close = (event) => { if (!root.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  const edit = () => { clearTimeout(timer.current); setOpen(false); setEditing(true); };
  return <div ref={root} className="relative">
    {editing ? <Input {...inputProps} id={id} ref={input} aria-label={label} onBlur={() => setEditing(false)} onKeyDown={(event) => {
      if (event.key === 'Enter' || event.key === 'Escape') { event.preventDefault(); setEditing(false); }
    }} /> : <button id={id} type="button" disabled={disabled} aria-label={label} aria-haspopup="listbox" aria-expanded={open} className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 text-left text-sm" onClick={(event) => {
      if (event.detail === 0) { setOpen(!open); return; }
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setOpen((current) => !current), 250);
    }} onDoubleClick={edit} onKeyDown={(event) => {
      if (event.key === 'F2') { event.preventDefault(); edit(); }
      if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); }
      if (event.key === 'Escape') setOpen(false);
    }}>
      <span>{options.find((option) => option.value === value)?.label || placeholder}</span><ChevronDown className="size-4 shrink-0" />
    </button>}
    {open && !editing && <div role="listbox" aria-label={label} className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-md border bg-background p-1 shadow-lg">
      {options.map((option) => <button key={option.value} type="button" role="option" aria-selected={option.value === value} className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-sage/30 focus:bg-sage/30" onClick={() => { onChange(option.value); setOpen(false); }} onKeyDown={(event) => { if (event.key === 'Escape') { setOpen(false); root.current?.querySelector('button')?.focus(); } }}>{option.label}</button>)}
      {!options.length && <p className="p-2 text-sm text-muted-foreground">No available times</p>}
    </div>}
  </div>;
}
