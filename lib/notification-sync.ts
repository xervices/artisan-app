import type { QueryClient } from '@tanstack/react-query';

interface NotificationRef {
  type?: string;
  referenceType?: string;
  referenceId?: string;
}

/**
 * Refreshes the job data a notification is about, so screens reflect the new state
 * (e.g. "Pending Payment" → "Track activities" once the customer pays) without
 * waiting for the 5-minute staleTime or a manual pull-to-refresh.
 */
export function invalidateQueriesForNotification(
  queryClient: QueryClient,
  { type, referenceType, referenceId }: NotificationRef
) {
  if (referenceType !== 'job') return;

  queryClient.invalidateQueries({ queryKey: ['user', 'jobs'] });
  if (referenceId) {
    queryClient.invalidateQueries({ queryKey: ['job', referenceId] });
  }
  if (type === 'payment_received') {
    queryClient.invalidateQueries({ queryKey: ['earnings'] });
  }
}
