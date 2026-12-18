import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listEnquiriesRequest, updateEnquiryRequest, getEnquiryHistoryRequest } from '../api/enquiries.api';

// The kanban board needs every enquiry across all 5 status columns at once — the backend caps
// `limit` at 100, generous for a single clinic's pipeline.
export function useEnquiries(params = {}) {
  return useQuery({
    queryKey: ['enquiries', 'board', params],
    queryFn: () => listEnquiriesRequest({ limit: 100, ...params }),
    enabled: !params.from || !params.to || params.from <= params.to,
  });
}

export function useUpdateEnquiry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ enquiryId, ...payload }) => updateEnquiryRequest(enquiryId, payload),
    onSuccess: (_, { enquiryId, status }) => {
      queryClient.invalidateQueries({ queryKey: ['enquiries'] });
      queryClient.invalidateQueries({ queryKey: ['enquiries', 'history', enquiryId] });
      if (status === 'converted') {
        for (const queryKey of [['users'], ['billing-overview'], ['insights'], ['plans', 'client-overview']]) {
          queryClient.invalidateQueries({ queryKey });
        }
      }
    },
  });
}

export function useEnquiryHistory(enquiryId) {
  return useQuery({
    queryKey: ['enquiries', 'history', enquiryId],
    queryFn: () => getEnquiryHistoryRequest(enquiryId),
    enabled: Boolean(enquiryId),
  });
}
