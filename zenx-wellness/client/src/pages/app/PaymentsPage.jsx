import { ClientPaymentsScreen } from '@/components/portal/billing/ClientPaymentsScreen';
import { useAuth } from '@/hooks/useAuth';
import { StaffPaymentsScreen } from '@/components/portal/billing/StaffPaymentsScreen';
export function PaymentsPage() {
  const { user } = useAuth();
  return user.role === 'client' ? <ClientPaymentsScreen /> : <StaffPaymentsScreen />;
}
