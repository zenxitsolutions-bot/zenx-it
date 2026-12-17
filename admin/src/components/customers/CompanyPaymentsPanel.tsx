import { useState } from 'react';
import { useLiveQuery } from '../../hooks/useLiveQuery';
import { apiClient, isDemoMode } from '../../lib/apiClient';
import { companiesService } from '../../services/companies';
import { emptyPayments, type CompanyPaymentSettings } from '../../types/payments';
import { PaymentSetupFields } from './PaymentSetupFields';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

export function CompanyPaymentsPanel({ companyId, canManage }: { companyId: string; canManage: boolean }) {
  const { data, loading, error, refresh } = useLiveQuery(async () => (await companiesService.get(companyId))?.paymentSettings || emptyPayments(), [companyId]);
  const [draft, setDraft] = useState<CompanyPaymentSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const save = async () => {
    if (!draft) return;
    setSaving(true); setMessage('');
    try {
      if (isDemoMode) throw new Error('Live company payment setup requires the connected API.');
      const { data: saved } = await apiClient.put<CompanyPaymentSettings>(`/companies/${companyId}/payments`, draft);
      setDraft(null); refresh(); setMessage(saved.syncPending ? 'Saved. Sync to the dietitian application is pending.' : 'Payment setup saved and synced.');
    } catch (err) {
      setMessage((err as { response?: { data?: { error?: string } }; message?: string }).response?.data?.error || (err as Error).message || 'Could not save payment setup.');
    } finally { setSaving(false); }
  };
  if (loading) return <Card className="p-6">Loading payment setup…</Card>;
  if (error) return <Card className="space-y-3 p-6"><p role="alert">Could not load payment setup.</p><Button type="button" onClick={refresh}>Try again</Button></Card>;
  return <Card className="space-y-4 p-6">
    <h3 className="font-display text-base text-offwhite">Company payment methods</h3>
    <fieldset disabled={!canManage || saving}><PaymentSetupFields value={draft || data || emptyPayments()} onChange={setDraft} companyId={companyId} /></fieldset>
    {message && <p role="status" className="text-sm text-dim">{message}</p>}
    {canManage && <div className="flex gap-2"><Button type="button" disabled={!draft || saving} onClick={save}>{saving ? 'Saving…' : 'Save payment setup'}</Button>{draft && <Button type="button" variant="secondary" disabled={saving} onClick={() => setDraft(null)}>Cancel</Button>}</div>}
  </Card>;
}
