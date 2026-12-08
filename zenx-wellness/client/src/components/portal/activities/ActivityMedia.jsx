import { useState } from 'react';
import { Dumbbell } from 'lucide-react';
import { activityImage } from '@/lib/activityImages';
export function ActivityMedia({ activity, className = '' }) {
  const [failed, setFailed] = useState([]);
  const media = activityImage(activity);
  const src = failed.includes(media.src) ? media.fallback : media.src;
  const display = src !== media.src ? activityImage({ ...activity, imageUrl: '' }) : media;
  return <figure className={`relative overflow-hidden bg-cream ${className}`}>
    {failed.includes(src) ? <span className="grid h-full min-h-28 place-items-center text-brand"><Dumbbell className="size-8" aria-hidden="true" /><span className="sr-only">Activity image unavailable</span></span> : <img src={src} alt={display.alt} loading="lazy" decoding="async" width="533" height="400" draggable={false} className="h-full w-full object-contain" onError={() => setFailed((previous) => [...previous,src])} />}
    {display.caption && !failed.includes(src) && <figcaption className="absolute bottom-2 right-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] text-muted-foreground">{display.caption}</figcaption>}
  </figure>;
}
