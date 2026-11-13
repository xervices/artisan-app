export interface VerificationUserData {
  firstName?: string;
  middleName?: string;
  lastName?: string;
  email?: string;
  dob?: string; // Format: YYYY-MM-DD
}

export interface VerificationMetadata {
  userId?: string;
  [key: string]: string | undefined;
}

export interface VerificationResult {
  status: 'success' | 'error' | 'cancelled';
  data?: Record<string, unknown>;
  message?: string;
}

export const DOJAH_WIDGET_ID = '6a168d63ac14ee1bf2efaa80';
export const DOJAH_BASE_URL = 'https://identity.dojah.io';

export function buildVerificationUrl(
  userData?: VerificationUserData,
  metadata?: VerificationMetadata
): string {
  const params = new URLSearchParams();

  params.append('widget_id', DOJAH_WIDGET_ID);

  if (userData) {
    if (userData.firstName) params.append('user_data[first_name]', userData.firstName);
    if (userData.middleName) params.append('user_data[middle_name]', userData.middleName);
    if (userData.lastName) params.append('user_data[last_name]', userData.lastName);
    if (userData.email) params.append('user_data[email]', userData.email);
    if (userData.dob) params.append('user_data[dob]', userData.dob);
  }

  if (metadata) {
    Object.entries(metadata).forEach(([key, value]) => {
      if (value) params.append(`metadata[${key}]`, value);
    });
  }

  return `${DOJAH_BASE_URL}?${params.toString()}`;
}

export type VerificationOutcome =
  | { kind: 'success'; result: VerificationResult }
  | { kind: 'error'; result: VerificationResult }
  | { kind: 'close' }
  | { kind: 'unrecognized' };

/**
 * Classifies a raw postMessage payload from the Dojah widget WebView.
 * This is the logic that previously left `onError` entirely unreachable —
 * every branch here now maps to an explicit, testable outcome.
 */
export function classifyVerificationMessage(rawData: string): VerificationOutcome {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(rawData);
  } catch {
    return { kind: 'unrecognized' };
  }

  const text = typeof data.text === 'string' ? data.text : undefined;

  if (
    data.type === 'success_message' ||
    text?.includes('Your verification has been successfully completed.')
  ) {
    return {
      kind: 'success',
      result: {
        status: 'success',
        data: (data.data as Record<string, unknown>) || data,
        message: 'Verification completed successfully',
      },
    };
  }

  if (data.type === 'success' || data.status === 'success') {
    return {
      kind: 'success',
      result: {
        status: 'success',
        data: (data.data as Record<string, unknown>) || data,
        message: data.message as string | undefined,
      },
    };
  }

  if (data.type === 'error' || data.status === 'error') {
    return {
      kind: 'error',
      result: {
        status: 'error',
        data: (data.data as Record<string, unknown>) || data,
        message: (data.message as string | undefined) || 'Verification failed',
      },
    };
  }

  if (data.type === 'close' || data.status === 'close') {
    return { kind: 'close' };
  }

  return { kind: 'unrecognized' };
}

export type SmileIdFlowStatus = 'success' | 'cancelled' | 'fail';

/**
 * If a WebView navigation has reached the Smile Link redirect URL, returns how the hosted
 * flow ended (Smile ID appends ?status=success|cancelled|fail), otherwise null.
 * 'success' only means "submitted" — the redirect can be forged, so the actual result
 * comes from the server's webhook.
 */
export function getSmileIdFlowStatus(url: string, redirectUrl: string): SmileIdFlowStatus | null {
  const isRedirect =
    url === redirectUrl || url.startsWith(`${redirectUrl}?`) || url.startsWith(`${redirectUrl}#`);
  if (!isRedirect) return null;

  const status = url.match(/[?&]status=([^&#]*)/)?.[1];
  if (status === 'success' || status === 'cancelled') return status;
  // A missing or unknown status means we can't tell it was submitted — treat it as failed.
  return 'fail';
}

/**
 * Classifies a WebView navigation URL against the Dojah redirect callback URL.
 */
export function classifyVerificationUrl(url: string, callbackUrl: string): VerificationOutcome {
  if (url === callbackUrl) {
    return {
      kind: 'success',
      result: { status: 'success', message: 'Verification completed successfully' },
    };
  }

  if (url.includes('error') || url.includes('verification-failed')) {
    return { kind: 'error', result: { status: 'error', message: 'Verification failed' } };
  }

  return { kind: 'unrecognized' };
}
