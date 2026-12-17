import { ArrowUpRight, Plus, Activity, Ruler, CalendarCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ProgressHero({ onAdd }) {
  return (
    <header className="progress-hero">
      <div className="progress-hero-copy">
        <span className="progress-eyebrow"><Activity size={15} aria-hidden="true" /> YOUR WELLNESS JOURNEY</span>
        <h1>Small steps.<br />A stronger you.</h1>
        <p>My progress — a clear view of your measurements, energy and the habits you’re building.</p>
        <Button onClick={onAdd} className="progress-add-button"><Plus size={18} aria-hidden="true" /> Add a check-in <ArrowUpRight size={18} aria-hidden="true" /></Button>
      </div>
      <div className="progress-hero-guide">
        <span className="progress-eyebrow">YOUR NEXT STEP</span>
        <h2>Make a little time for you.</h2>
        <p>Check in regularly to build a picture of how you feel over time.</p>
        <div><span><Ruler size={17} aria-hidden="true" /> Record measurements</span><span><Activity size={17} aria-hidden="true" /> Notice your energy</span><span><CalendarCheck size={17} aria-hidden="true" /> Review with your dietitian</span></div>
      </div>
    </header>
  );
}
