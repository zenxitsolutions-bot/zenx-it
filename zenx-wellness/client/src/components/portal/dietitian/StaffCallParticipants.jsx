import { FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export function StaffCallParticipants({ booking }) {
  const { form, clients, hosts, clientsQuery, hostsQuery, isAdmin, isPending, changeClient, changeHost } = booking;
  return <>
    <FormField control={form.control} name="client" render={({ field }) => <FormItem>
      <FormLabel>Client</FormLabel>
      <Select value={field.value || ''} onValueChange={changeClient} disabled={isPending || clientsQuery.isLoading || clientsQuery.isError || !clients.length}>
        <FormControl><SelectTrigger className="w-full"><SelectValue placeholder={clientsQuery.isLoading ? 'Loading clients…' : 'Choose a client'} /></SelectTrigger></FormControl>
        <SelectContent>{clients.map((client) => <SelectItem key={client._id} value={client._id}>{client.name}</SelectItem>)}</SelectContent>
      </Select><FormMessage />
    </FormItem>} />
    {clientsQuery.isError ? <p role="alert" className="text-sm text-destructive">Could not load clients. <button type="button" className="underline" onClick={() => clientsQuery.refetch()}>Retry clients</button></p>
      : !clientsQuery.isLoading && !clients.length && <p className="text-sm text-muted-foreground">No clients are available. Add or assign a client before booking.</p>}
    {isAdmin && <>
      <FormField control={form.control} name="dietitian" render={({ field }) => <FormItem>
        <FormLabel>Dietitian</FormLabel>
        <Select value={field.value || ''} onValueChange={changeHost} disabled={isPending || hostsQuery.isLoading || hostsQuery.isError || !hosts.length}>
          <FormControl><SelectTrigger className="w-full"><SelectValue placeholder={hostsQuery.isLoading ? 'Loading dietitians…' : 'Choose a dietitian'} /></SelectTrigger></FormControl>
          <SelectContent>{hosts.map((host) => <SelectItem key={host._id} value={host._id}>{host.name}</SelectItem>)}</SelectContent>
        </Select><FormMessage />
      </FormItem>} />
      {hostsQuery.isError ? <p role="alert" className="text-sm text-destructive">Could not load dietitians. <button type="button" className="underline" onClick={() => hostsQuery.refetch()}>Retry dietitians</button></p>
        : !hostsQuery.isLoading && !hosts.length && <p className="text-sm text-muted-foreground">No active dietitians are available for booking.</p>}
    </>}
  </>;
}
