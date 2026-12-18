import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createUserRequest, listUsersRequest, resetUserPasswordRequest, updateMeRequest, updateUserRequest } from '../api/users.api';

// Admin-only: the full user directory, optionally filtered by role.
export function useUsers(filter, enabled = true) {
  return useQuery({ queryKey: ['users', 'all', filter ?? {}], queryFn: () => listUsersRequest(filter), enabled });
}

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createUserRequest,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['billing-overview'] });
      queryClient.invalidateQueries({ queryKey: ['insights'] });
      queryClient.invalidateQueries({ queryKey: ['plans', 'client-overview'] });
    },
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, ...patch }) => updateUserRequest(userId, patch),
    onSuccess: (updated, { userId }) => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['plans', 'client-overview'] });
      if (userId) queryClient.setQueryData(['users', userId], updated);
    },
  });
}

export function useResetUserPassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, password }) => resetUserPasswordRequest(userId, { password }),
    onSuccess: (_data, { userId }) => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      if (userId) queryClient.invalidateQueries({ queryKey: ['users', userId] });
    },
  });
}

// Dietitian-only: sets the IANA zone their weekly hours/exceptions are interpreted in (spec
// §2026-round2-fixes item 7). Callers should also feed the returned user into
// useAuth().updateUser so AuthContext stays in sync without a reload.
export function useUpdateTimezone() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (timezone) => updateMeRequest({ timezone }),
    onSuccess: () => {
      for (const queryKey of [['calls', 'available-slots'], ['insights'], ['users']]) {
        queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

// Any role: timezone/country/dateFormat/timeFormat together (PreferencesFields.jsx). Callers should
// also feed the returned user into useAuth().updateUser so AuthContext stays in sync without a
// reload — same convention as useUpdateTimezone above.
export function useUpdatePreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch) => updateMeRequest(patch),
    onSuccess: () => {
      for (const queryKey of [['calls', 'available-slots'], ['insights'], ['users']]) {
        queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}
