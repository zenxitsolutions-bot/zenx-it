import { ActivityLibrary } from '@/components/portal/activities/ActivityLibrary';
import { ScreenHeader } from '@/components/portal/shared/ScreenHeader';
export function ActivitiesPage() {
  return <div className="portal-page"><ScreenHeader eyebrow="Movement & wellbeing" title="Exercise & Yoga" description="Build reusable activities, then assign suitable targets from the weekly planner." /><ActivityLibrary /></div>;
}
