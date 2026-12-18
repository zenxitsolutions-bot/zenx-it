import { useState } from 'react';
import { toast } from 'sonner';
import { planRangeDates } from '@/lib/calendarDate';
import { applySavedActivityDraft, savedActivityAssignments } from '@/lib/savedPlanActivities';

export function useSavedActivityDraft({ activities = [], onChange, week, weekEnd, disabled, relativeDays = false, catalog = [] }) {
  const [dialog, setDialog] = useState(null);
  const dates = planRangeDates(week, weekEnd);
  const assignments = savedActivityAssignments(activities, catalog, week);
  function openAssignment(values) {
    if (disabled || !values.activity) return;
    setDialog({ ...values, dates, relativeDays, disabled, initialDates: values.initialDates ?? values.dates,
      initialDate: values.initialDate ?? values.date ?? dates[0] });
  }
  function editAssignment(item) {
    openAssignment({ activity: item.activity, initialAssignment: item,
      initialDate: item.date, initialDates: [item.date] });
  }
  function removeAssignment(id) {
    if (!disabled) onChange(activities.filter((item) => item.localId !== id));
  }
  function closeDialog() { setDialog(null); }
  function applyAssignment(values) {
    if (disabled || !dialog) return;
    try {
      const result = applySavedActivityDraft(activities, { ...values, activity: dialog.activity,
        localId: dialog.initialAssignment?._id }, week, weekEnd);
      if (result.added || result.updated) {
        onChange(result.activities);
        dialog.onAssigned?.(result);
        toast.success(result.updated ? 'Activity updated in this plan.' : `${result.added} activity assignment(s) added to this plan.`);
        closeDialog();
      } else toast.info('This activity is already assigned at the selected dates and time.');
      if (result.skipped) toast.info(`${result.skipped} duplicate assignment(s) skipped.`);
    } catch (error) { toast.error(error.message); }
  }
  return { assignments, openAssignment, editAssignment, removeAssignment, dialog, closeDialog, applyAssignment };
}
