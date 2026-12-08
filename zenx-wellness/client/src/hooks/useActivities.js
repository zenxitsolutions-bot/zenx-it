import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as api from '@/api/activities.api';
export function useActivities(enabled=true) {
  return useQuery({queryKey:['activities'],queryFn:api.listActivities,enabled});
}
export function useActivityAssignments({client,from,to,enabled=true}) {
  return useQuery({queryKey:['activity-assignments',client ?? 'mine',from,to],queryFn:()=>api.listActivityAssignments({client,from,to}),enabled:enabled && Boolean(from && to),refetchInterval:20000});
}
export function useActivityAction(action) {
  const queryClient=useQueryClient();
  return useMutation({mutationFn:api[action],onSuccess:()=>queryClient.invalidateQueries({queryKey:action==='saveActivity'?['activities']:['activity-assignments']})});
}
