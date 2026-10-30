import { getErrorMessage, unwrapQueryData } from './helpers';

describe('getErrorMessage', () => {
  it('returns the error message when present', () => {
    expect(getErrorMessage({ message: 'Not found' })).toBe('Not found');
  });

  it('joins an array of messages', () => {
    expect(getErrorMessage({ message: ['Field a is required', 'Field b is required'] })).toBe(
      'Field a is required, Field b is required'
    );
  });

  it('falls back when there is no message', () => {
    expect(getErrorMessage({}, 'Something went wrong')).toBe('Something went wrong');
  });

  it('uses the default fallback when none is provided', () => {
    expect(getErrorMessage({})).toBe('An error occurred');
  });
});

describe('unwrapQueryData', () => {
  it('returns data when there is no error', () => {
    expect(unwrapQueryData({ data: { id: '1' } })).toEqual({ id: '1' });
  });

  // This is the exact bug: a queryFn that returns `undefined` on error instead
  // of throwing crashes React Query with "Query data cannot be undefined."
  it('throws using the error message when the result has an error', () => {
    expect(() =>
      unwrapQueryData({ error: { message: 'Artisan profile not found' } }, 'Failed to load')
    ).toThrow('Artisan profile not found');
  });

  it('throws the fallback message when the error has no message', () => {
    expect(() => unwrapQueryData({ error: {} }, 'Failed to load profile')).toThrow(
      'Failed to load profile'
    );
  });

  it('throws the fallback when data is undefined and there is no error object', () => {
    expect(() => unwrapQueryData({}, 'Failed to load profile')).toThrow('Failed to load profile');
  });

  it('uses the default fallback message when none is provided', () => {
    expect(() => unwrapQueryData({})).toThrow('An error occurred');
  });

  it('does not throw for falsy-but-defined data (e.g. empty array or zero)', () => {
    expect(unwrapQueryData({ data: [] })).toEqual([]);
    expect(unwrapQueryData({ data: 0 })).toBe(0);
    expect(unwrapQueryData({ data: null })).toBeNull();
  });
});
