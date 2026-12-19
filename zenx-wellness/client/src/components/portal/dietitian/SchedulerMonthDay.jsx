export function SchedulerMonthDay({ day, today, month, canCreate, onCreate, children }) {
  return <div className={`scheduler-month-day ${day === today ? 'scheduler-today' : ''} ${day.slice(0, 7) !== month ? 'scheduler-outside' : ''}`}>
    {canCreate && <button type="button" className="scheduler-date-slot" aria-label={`Calendar actions for ${day}`} onClick={() => onCreate(day)} />}
    <div className="scheduler-month-content">
      <span className="mb-2 block text-sm font-semibold">{Number(day.slice(-2))}{canCreate && ' +'}</span>
      {children}
    </div>
  </div>;
}
