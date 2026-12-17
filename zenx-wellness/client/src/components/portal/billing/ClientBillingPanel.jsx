import { BillingAccountRail } from './BillingAccountRail';
import { useAuth } from '@/hooks/useAuth';
import { useBilling } from '@/hooks/useBilling';
import { hasPermission } from '@/lib/permissions';
import { BillingStaffOverview } from './BillingStaffOverview';
import { useState } from 'react';
import { BillingConfigForm } from './BillingConfigForm';
import { RecordPaymentForm } from './RecordPaymentForm';
import { BillingAccessForm } from './BillingAccessForm';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { BillingPaymentHistory } from './BillingPaymentHistory';
export function ClientBillingPanel({ clientId }) {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch, save, saving } = useBilling(clientId);
  const [tab, setTab] = useState(null);
  const canManage = hasPermission(user,'payments.manage');
  const canAccess = hasPermission(user,'payments.automation') || hasPermission(user,'payments.access');
  if (isLoading) return <p>Loading payments...</p>;
  if (isError) return <div>Could not load payments. <Button onClick={() => refetch()}>Try again</Button></div>;
  return <div className="billing-client-workspace min-w-0">
    <BillingAccountRail data={data} canManage={canManage} onTab={setTab} />
    <Tabs className="billing-workspace-tabs" value={tab ?? (data.configured || !canManage ? 'overview' : 'details')} onValueChange={setTab}>
      <TabsList className="billing-workspace-navigation mb-3 h-auto w-full flex-wrap justify-start">
        <TabsTrigger value="overview">Overview</TabsTrigger>
        {data.configured && <TabsTrigger value="history">History</TabsTrigger>}
        {hasPermission(user,'payments.manage') && <><TabsTrigger value="details">Fee details</TabsTrigger>{data.configured && <TabsTrigger value="record">Record payment</TabsTrigger>}</>}
        {data.configured && (hasPermission(user,'payments.automation') || hasPermission(user,'payments.access')) && <TabsTrigger value="access">Access</TabsTrigger>}
      </TabsList>
      <TabsContent value="overview"><BillingStaffOverview save={save} saving={saving} data={data} canManage={canManage} canAccess={canAccess} onTab={setTab} /></TabsContent>
      {data.configured && <TabsContent value="history"><BillingPaymentHistory data={data} staff /></TabsContent>}
      {hasPermission(user,'payments.manage') && <><TabsContent value="details"><BillingConfigForm data={data} save={save} saving={saving} /></TabsContent>{data.configured && <TabsContent value="record"><RecordPaymentForm data={data} save={save} saving={saving} /></TabsContent>}</>}
      {data.configured && (hasPermission(user,'payments.automation') || hasPermission(user,'payments.access')) && <TabsContent value="access"><BillingAccessForm data={data} save={save} saving={saving} /></TabsContent>}
    </Tabs>
  </div>;
}
