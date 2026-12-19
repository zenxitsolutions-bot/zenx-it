import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { useAuth } from './useAuth';
import { useViewerTimezone } from './useViewerTimezone';
import { useClients, useDietitians } from './useClients';
import { useCreateCall, useUpdateCall } from './useCalls';
import { activeBookingHosts, bookingPersonId, defaultBookingHost, staffCallSchema } from '../lib/staffCallBooking';
import { DEFAULT_CALL_REMINDER_VALUE, reminderValueToMinutes } from '../lib/callScheduling';
import { todayDateValue, zonedCalendarDate } from '../lib/timezone';

export function useStaffCallBooking({ open, onOpenChange, mode, call, initialScheduledAt, initialClientId = '', initialDietitianId = '' }) {
  const { user } = useAuth();
  const { timezone } = useViewerTimezone();
  const isAdmin = user.role === 'admin', isReschedule = mode === 'reschedule';
  const clientsQuery = useClients();
  const hostsQuery = useDietitians(open && isAdmin && !isReschedule);
  const clients = useMemo(() => clientsQuery.data ?? [], [clientsQuery.data]);
  const hosts = useMemo(() => activeBookingHosts(hostsQuery.data), [hostsQuery.data]);
  const createCall = useCreateCall(), updateCall = useUpdateCall();
  const isPending = isReschedule ? updateCall.isPending : createCall.isPending;
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [date, setDate] = useState(() => todayDateValue(timezone));
  const initialized = useRef(false);
  const form = useForm({ resolver: zodResolver(staffCallSchema({ isAdmin, isReschedule })), defaultValues: {
    client: '', dietitian: '', scheduledAt: '', notes: '', reminderMinutesBefore: DEFAULT_CALL_REMINDER_VALUE,
  } });
  const clientId = isReschedule ? bookingPersonId(call?.client) : form.watch('client');
  const selectedClient = clients.find((client) => client._id === clientId) ?? (isReschedule ? call?.client : null);
  const dietitianId = isReschedule ? bookingPersonId(call?.dietitian) || user._id : isAdmin ? form.watch('dietitian') : user._id;

  useEffect(() => {
    if (!open) return;
    initialized.current = false;
    const scheduledAt = isReschedule && call ? call.scheduledAt : initialScheduledAt || '';
    setDurationMinutes(isReschedule ? call?.durationMinutes ?? 30 : 30);
    form.reset({ client: isReschedule ? '' : initialClientId, dietitian: '', scheduledAt, notes: '', reminderMinutesBefore: DEFAULT_CALL_REMINDER_VALUE });
    setDate(scheduledAt ? zonedCalendarDate(scheduledAt, timezone) : todayDateValue(timezone));
  }, [open, isReschedule, call, initialScheduledAt, initialClientId, initialDietitianId, form, timezone]);

  useEffect(() => {
    if (!open || isReschedule || initialized.current || clientsQuery.isLoading || clientsQuery.isError
      || (isAdmin && (hostsQuery.isLoading || hostsQuery.isError))) return;
    const client = clients.find((item) => item._id === form.getValues('client'));
    if (!client && form.getValues('client')) form.setValue('client', '');
    form.setValue('dietitian', isAdmin ? defaultBookingHost(client, hosts, initialDietitianId) : user._id);
    initialized.current = true;
  }, [open, isReschedule, clientsQuery.isLoading, clientsQuery.isError, hostsQuery.isLoading, hostsQuery.isError, isAdmin, clients, hosts, initialDietitianId, user._id, form]);

  function changeClient(next) {
    const previousClient = form.getValues('client'), previousHost = form.getValues('dietitian');
    const preferred = previousClient ? '' : previousHost;
    const host = isAdmin ? defaultBookingHost(clients.find((item) => item._id === next), hosts, preferred) : user._id;
    form.setValue('client', next, { shouldDirty: true, shouldValidate: true });
    form.setValue('dietitian', host, { shouldDirty: true, shouldValidate: true });
    if ((previousClient && previousClient !== next) || (previousHost && previousHost !== host)) form.setValue('scheduledAt', '');
  }
  function changeHost(next) {
    if (form.getValues('dietitian') && form.getValues('dietitian') !== next) form.setValue('scheduledAt', '');
    form.setValue('dietitian', next, { shouldDirty: true, shouldValidate: true });
  }
  function submit(values) {
    const duration = Number(durationMinutes);
    if (!Number.isInteger(duration) || duration < 1 || duration > 1440) { toast.error('Enter a duration between 1 and 1440 minutes.'); return; }
    const callbacks = {
      onSuccess: () => { toast.success(isReschedule ? 'Call rescheduled.' : 'Call scheduled.'); onOpenChange(false); },
      onError: (error) => toast.error(error.response?.data?.error || `We couldn't ${isReschedule ? 'reschedule' : 'schedule'} that — please try again.`),
    };
    if (isReschedule) { updateCall.mutate({ callId: call._id, durationMinutes: duration, scheduledAt: values.scheduledAt }, callbacks); return; }
    if (clientsQuery.isLoading || clientsQuery.isError || !clients.some((client) => client._id === values.client)) {
      form.setError('client', { message: 'Choose an available client before booking.' }); return;
    }
    if (isAdmin && (hostsQuery.isLoading || hostsQuery.isError || !hosts.some((host) => host._id === values.dietitian))) {
      form.setError('dietitian', { message: 'Choose an active dietitian before booking.' }); return;
    }
    createCall.mutate({ client: values.client, ...(isAdmin ? { dietitian: values.dietitian } : {}),
      durationMinutes: duration, scheduledAt: values.scheduledAt, notes: values.notes || undefined,
      reminderMinutesBefore: reminderValueToMinutes(values.reminderMinutesBefore),
    }, callbacks);
  }
  const participantsUnavailable = !isReschedule && (clientsQuery.isLoading || clientsQuery.isError || !clients.length
    || (isAdmin && (hostsQuery.isLoading || hostsQuery.isError || !hosts.length)));
  return { form, isAdmin, isReschedule, isPending, participantsUnavailable, clientsQuery, hostsQuery, clients, hosts,
    selectedClient, dietitianId, date, setDate, durationMinutes, setDurationMinutes, changeClient, changeHost, submit };
}
