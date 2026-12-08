import { EditableBookingSelect } from './EditableBookingSelect';
export function CallDurationField({ value, onChange }) {
  const duration = Number(value);
  const options = [15, 30, 45, 60].map((minutes) => ({value:minutes, label:minutes === 60 ? '1 hour' : minutes+' minutes'}));
  if (Number.isFinite(duration) && duration > 0 && !options.some((option) => option.value === duration)) options.push({value:duration,label:duration+' minutes'});
  return <div className="grid gap-2">
    <label className="text-sm font-medium" htmlFor="call-duration">Call duration</label>
    <EditableBookingSelect id="call-duration" label="Call duration" value={duration} options={options} placeholder="Choose duration" onChange={onChange} inputProps={{type:'number',min:1,max:1440,step:1,value,onChange:(event)=>onChange(event.target.value),placeholder:'Minutes'}} />
    <p className="text-xs text-muted-foreground">Double-click to enter minutes manually. Press F2 with a keyboard.</p>
  </div>;
}
