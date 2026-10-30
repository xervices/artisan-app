import {
  getVerificationStuckTier,
  VERIFICATION_RETRY_THRESHOLD_HOURS,
  VERIFICATION_SUPPORT_THRESHOLD_HOURS,
} from './verify-account.utils';

const now = new Date('2026-01-10T00:00:00.000Z');

function hoursAgo(hours: number): string {
  return new Date(now.getTime() - hours * 60 * 60 * 1000).toISOString();
}

describe('getVerificationStuckTier', () => {
  it('is none for any status other than in_progress', () => {
    expect(getVerificationStuckTier('pending', hoursAgo(100), now)).toBe('none');
    expect(getVerificationStuckTier('rejected', hoursAgo(100), now)).toBe('none');
    expect(getVerificationStuckTier('verified', hoursAgo(100), now)).toBe('none');
    expect(getVerificationStuckTier(undefined, hoursAgo(100), now)).toBe('none');
  });

  it('is none when updatedAt is missing', () => {
    expect(getVerificationStuckTier('in_progress', undefined, now)).toBe('none');
  });

  it('is none when updatedAt cannot be parsed', () => {
    expect(getVerificationStuckTier('in_progress', 'not-a-date', now)).toBe('none');
  });

  it('is none when in_progress but within the retry threshold', () => {
    expect(getVerificationStuckTier('in_progress', hoursAgo(10), now)).toBe('none');
  });

  it('is retry once in_progress has sat past the retry threshold', () => {
    expect(getVerificationStuckTier('in_progress', hoursAgo(25), now)).toBe('retry');
  });

  it('treats the exact retry threshold boundary as retry', () => {
    expect(getVerificationStuckTier('in_progress', hoursAgo(24), now)).toBe('retry');
  });

  it('is support once in_progress has sat past the support threshold', () => {
    expect(getVerificationStuckTier('in_progress', hoursAgo(49), now)).toBe('support');
  });

  it('treats the exact support threshold boundary as support', () => {
    expect(getVerificationStuckTier('in_progress', hoursAgo(48), now)).toBe('support');
  });

  it('defaults to the standard 24h/48h thresholds when none are passed', () => {
    expect(getVerificationStuckTier('in_progress', hoursAgo(25))).not.toBe('none');
    expect(VERIFICATION_RETRY_THRESHOLD_HOURS).toBe(24);
    expect(VERIFICATION_SUPPORT_THRESHOLD_HOURS).toBe(48);
  });

  it('respects custom thresholds', () => {
    expect(getVerificationStuckTier('in_progress', hoursAgo(5), now, 4, 8)).toBe('retry');
    expect(getVerificationStuckTier('in_progress', hoursAgo(3), now, 4, 8)).toBe('none');
    expect(getVerificationStuckTier('in_progress', hoursAgo(9), now, 4, 8)).toBe('support');
  });
});
