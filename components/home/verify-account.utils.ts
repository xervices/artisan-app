// How long an artisan can sit in `in_progress` before we nudge them, and
// before we escalate to a support prompt. The server has no dedicated
// "status changed at" timestamp — `updatedAt` is the closest available proxy
// (it also moves on unrelated profile edits, so this is a best-effort signal,
// not an exact one).
export const VERIFICATION_RETRY_THRESHOLD_HOURS = 24;
export const VERIFICATION_SUPPORT_THRESHOLD_HOURS = 48;

export type VerificationStuckTier = 'none' | 'retry' | 'support';

export function getVerificationStuckTier(
  verificationStatus: string | undefined,
  updatedAt: string | undefined,
  now: Date = new Date(),
  retryThresholdHours: number = VERIFICATION_RETRY_THRESHOLD_HOURS,
  supportThresholdHours: number = VERIFICATION_SUPPORT_THRESHOLD_HOURS
): VerificationStuckTier {
  if (verificationStatus !== 'in_progress' || !updatedAt) return 'none';

  const updatedAtMs = new Date(updatedAt).getTime();
  if (Number.isNaN(updatedAtMs)) return 'none';

  const hoursSinceUpdate = (now.getTime() - updatedAtMs) / (1000 * 60 * 60);
  if (hoursSinceUpdate >= supportThresholdHours) return 'support';
  if (hoursSinceUpdate >= retryThresholdHours) return 'retry';
  return 'none';
}
