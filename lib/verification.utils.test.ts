import { decideCameraPermissionAction, isValidNin, normalizeNin } from './verification.utils';

describe('decideCameraPermissionAction', () => {
  it('proceeds straight to the widget when permission is already granted', () => {
    expect(decideCameraPermissionAction({ granted: true, canAskAgain: true })).toEqual({
      kind: 'proceed',
    });
    // Even if canAskAgain happens to be false, a granted permission always proceeds.
    expect(decideCameraPermissionAction({ granted: true, canAskAgain: false })).toEqual({
      kind: 'proceed',
    });
  });

  it('requests permission when not yet granted but still askable', () => {
    expect(decideCameraPermissionAction({ granted: false, canAskAgain: true })).toEqual({
      kind: 'request',
    });
  });

  // This is the exact case that used to leave users stuck with a frozen
  // camera and zero feedback on the selfie step.
  it('is blocked (must go to Settings) when permanently denied', () => {
    expect(decideCameraPermissionAction({ granted: false, canAskAgain: false })).toEqual({
      kind: 'blocked',
    });
  });

  it('requests permission when the permission state is not yet known', () => {
    expect(decideCameraPermissionAction(null)).toEqual({ kind: 'request' });
    expect(decideCameraPermissionAction(undefined)).toEqual({ kind: 'request' });
  });
});

describe('normalizeNin', () => {
  it('strips spaces, dashes and other non-digits from pasted values', () => {
    expect(normalizeNin('123 4567-8901')).toBe('12345678901');
  });

  it('caps the value at 11 digits', () => {
    expect(normalizeNin('123456789012345')).toBe('12345678901');
  });
});

describe('isValidNin', () => {
  it('accepts exactly 11 digits', () => {
    expect(isValidNin('12345678901')).toBe(true);
  });

  it('rejects too short, too long and non-numeric values', () => {
    expect(isValidNin('1234567890')).toBe(false);
    expect(isValidNin('123456789012')).toBe(false);
    expect(isValidNin('1234567890a')).toBe(false);
    expect(isValidNin('')).toBe(false);
  });
});
