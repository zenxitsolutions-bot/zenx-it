import { Navigate, useParams } from 'react-router-dom';

export function SavedWeeklyPlansPage() {
  const { companySlug } = useParams();
  return <Navigate to={`/${companySlug}/app/plan?tab=saved`} replace />;
}
