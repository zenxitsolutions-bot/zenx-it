import { ActivityLibrary } from '@/components/portal/activities/ActivityLibrary';
export function ActivitiesPage() {
  return <div className="mx-auto max-w-6xl p-4 md:p-9"><h1 className="mb-2 text-3xl font-semibold text-forest">Exercise &amp; Yoga</h1><p className="mb-6 text-muted-foreground">Build reusable activities, then assign them from the weekly planner. Choose suitable targets for each client.</p><ActivityLibrary /></div>;
}
