import {
  buildVerificationUrl,
  classifyVerificationMessage,
  classifyVerificationUrl,
  DOJAH_BASE_URL,
  DOJAH_WIDGET_ID,
  getSmileIdFlowStatus,
} from './verification-profile-sheet.utils';

describe('buildVerificationUrl', () => {
  it('always includes the widget_id', () => {
    const url = buildVerificationUrl();
    expect(url.startsWith(DOJAH_BASE_URL)).toBe(true);
    expect(new URL(url).searchParams.get('widget_id')).toBe(DOJAH_WIDGET_ID);
  });

  it('includes provided user data fields', () => {
    const url = buildVerificationUrl({
      firstName: 'Jane',
      lastName: 'Doe',
      email: 'jane@example.com',
    });
    const params = new URL(url).searchParams;

    expect(params.get('user_data[first_name]')).toBe('Jane');
    expect(params.get('user_data[last_name]')).toBe('Doe');
    expect(params.get('user_data[email]')).toBe('jane@example.com');
  });

  it('omits user data fields that are not provided', () => {
    const url = buildVerificationUrl({ email: 'jane@example.com' });
    const params = new URL(url).searchParams;

    expect(params.has('user_data[first_name]')).toBe(false);
    expect(params.has('user_data[middle_name]')).toBe(false);
    expect(params.get('user_data[email]')).toBe('jane@example.com');
  });

  it('includes metadata fields with the metadata[] prefix', () => {
    const url = buildVerificationUrl(undefined, { userId: 'artisan-uuid-123' });
    const params = new URL(url).searchParams;

    expect(params.get('metadata[userId]')).toBe('artisan-uuid-123');
  });

  it('omits metadata fields with falsy values', () => {
    const url = buildVerificationUrl(undefined, { userId: undefined });
    const params = new URL(url).searchParams;

    expect(params.has('metadata[userId]')).toBe(false);
  });
});

describe('classifyVerificationMessage', () => {
  it('classifies the legacy success text message', () => {
    const outcome = classifyVerificationMessage(
      JSON.stringify({ text: 'Your verification has been successfully completed.' })
    );

    expect(outcome.kind).toBe('success');
  });

  it('classifies an explicit success type', () => {
    const outcome = classifyVerificationMessage(
      JSON.stringify({ type: 'success', data: { foo: 'bar' } })
    );

    expect(outcome).toEqual({
      kind: 'success',
      result: { status: 'success', data: { foo: 'bar' }, message: undefined },
    });
  });

  it('classifies an explicit success status', () => {
    const outcome = classifyVerificationMessage(JSON.stringify({ status: 'success' }));
    expect(outcome.kind).toBe('success');
  });

  // This is the exact bug being fixed: the widget's error signal now actually
  // produces a classified 'error' outcome the app can act on.
  it('classifies an explicit error type with a message', () => {
    const outcome = classifyVerificationMessage(
      JSON.stringify({ type: 'error', message: 'Face mismatch' })
    );

    expect(outcome).toEqual({
      kind: 'error',
      result: {
        status: 'error',
        data: { type: 'error', message: 'Face mismatch' },
        message: 'Face mismatch',
      },
    });
  });

  it('prefers the nested data field over the raw payload when present', () => {
    const outcome = classifyVerificationMessage(
      JSON.stringify({ type: 'error', message: 'Face mismatch', data: { reason: 'blurry' } })
    );

    expect((outcome as any).result.data).toEqual({ reason: 'blurry' });
  });

  it('classifies an explicit error status', () => {
    const outcome = classifyVerificationMessage(JSON.stringify({ status: 'error' }));
    expect(outcome.kind).toBe('error');
  });

  it('falls back to a generic error message when none is provided', () => {
    const outcome = classifyVerificationMessage(JSON.stringify({ type: 'error' }));

    expect(outcome).toMatchObject({ kind: 'error', result: { message: 'Verification failed' } });
  });

  it('classifies a close signal', () => {
    const outcome = classifyVerificationMessage(JSON.stringify({ type: 'close' }));
    expect(outcome).toEqual({ kind: 'close' });
  });

  it('classifies unrecognized JSON as unrecognized', () => {
    const outcome = classifyVerificationMessage(JSON.stringify({ type: 'something_else' }));
    expect(outcome).toEqual({ kind: 'unrecognized' });
  });

  it('classifies malformed JSON as unrecognized instead of throwing', () => {
    expect(() => classifyVerificationMessage('not json')).not.toThrow();
    expect(classifyVerificationMessage('not json')).toEqual({ kind: 'unrecognized' });
  });
});

describe('classifyVerificationUrl', () => {
  const callbackUrl = 'https://example.com/';

  it('classifies the callback URL as success', () => {
    const outcome = classifyVerificationUrl(callbackUrl, callbackUrl);
    expect(outcome.kind).toBe('success');
  });

  it('classifies a URL containing "error" as an error', () => {
    const outcome = classifyVerificationUrl('https://identity.dojah.io/error', callbackUrl);
    expect(outcome.kind).toBe('error');
  });

  it('classifies a URL containing "verification-failed" as an error', () => {
    const outcome = classifyVerificationUrl(
      'https://identity.dojah.io/verification-failed',
      callbackUrl
    );
    expect(outcome.kind).toBe('error');
  });

  it('classifies an unrelated in-widget navigation as unrecognized', () => {
    const outcome = classifyVerificationUrl('https://identity.dojah.io/step/liveness', callbackUrl);
    expect(outcome).toEqual({ kind: 'unrecognized' });
  });
});

describe('getSmileIdFlowStatus', () => {
  const redirectUrl = 'https://api.getxervices.com/api/verification/smileid/complete';

  it('reads the status Smile ID appends to the redirect', () => {
    expect(getSmileIdFlowStatus(`${redirectUrl}?status=success&user_id=x`, redirectUrl)).toBe(
      'success'
    );
    expect(getSmileIdFlowStatus(`${redirectUrl}?status=cancelled`, redirectUrl)).toBe('cancelled');
    expect(getSmileIdFlowStatus(`${redirectUrl}?user_id=x&status=fail`, redirectUrl)).toBe('fail');
  });

  it('treats a redirect without a known status as failed', () => {
    expect(getSmileIdFlowStatus(redirectUrl, redirectUrl)).toBe('fail');
    expect(getSmileIdFlowStatus(`${redirectUrl}?status=weird`, redirectUrl)).toBe('fail');
    expect(getSmileIdFlowStatus(`${redirectUrl}#done`, redirectUrl)).toBe('fail');
  });

  it('ignores navigation inside the hosted flow', () => {
    expect(
      getSmileIdFlowStatus('https://links.usesmileid.com/v3/9544/ref-1/selfie', redirectUrl)
    ).toBeNull();
  });

  it('does not match a URL that merely starts with the redirect path', () => {
    expect(getSmileIdFlowStatus(`${redirectUrl}-other`, redirectUrl)).toBeNull();
  });
});
