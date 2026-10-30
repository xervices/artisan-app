jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn().mockResolvedValue(null),
    setItem: jest.fn().mockResolvedValue(undefined),
    removeItem: jest.fn().mockResolvedValue(undefined),
  },
}));

import { useLocationConsentStore } from './location-consent-store';

const initialState = useLocationConsentStore.getState();

beforeEach(() => {
  useLocationConsentStore.setState(initialState, true);
});

describe('show/respond', () => {
  it('shows the prompt and resolves true when the user consents', async () => {
    const promise = useLocationConsentStore.getState().show();

    expect(useLocationConsentStore.getState().visible).toBe(true);

    useLocationConsentStore.getState().respond(true);

    await expect(promise).resolves.toBe(true);
    expect(useLocationConsentStore.getState().visible).toBe(false);
    expect(useLocationConsentStore.getState().hasConsented).toBe(true);
  });

  it('resolves false when the user declines, without recording consent', async () => {
    const promise = useLocationConsentStore.getState().show();

    useLocationConsentStore.getState().respond(false);

    await expect(promise).resolves.toBe(false);
    expect(useLocationConsentStore.getState().hasConsented).toBe(false);
  });

  it('does not downgrade a previously recorded consent on a later decline', async () => {
    useLocationConsentStore.setState({ hasConsented: true });

    const promise = useLocationConsentStore.getState().show();
    useLocationConsentStore.getState().respond(false);
    await promise;

    // Declining a re-prompt (e.g. after permissions were revoked in OS settings)
    // must not erase a consent the user already gave previously.
    expect(useLocationConsentStore.getState().hasConsented).toBe(true);
  });

  it('clears the pending resolver after responding', async () => {
    const promise = useLocationConsentStore.getState().show();
    useLocationConsentStore.getState().respond(true);
    await promise;

    expect(useLocationConsentStore.getState().resolve).toBeNull();
  });

  it('cancels a stale pending prompt with false when show() is called again before it resolves', async () => {
    const firstPromise = useLocationConsentStore.getState().show();
    const secondPromise = useLocationConsentStore.getState().show();

    // The first call was superseded and resolved false automatically...
    await expect(firstPromise).resolves.toBe(false);

    // ...while the second call is still the live, pending one.
    expect(useLocationConsentStore.getState().visible).toBe(true);
    useLocationConsentStore.getState().respond(true);
    await expect(secondPromise).resolves.toBe(true);
  });
});

describe('resetConsent', () => {
  it('clears a previously recorded consent', () => {
    useLocationConsentStore.setState({ hasConsented: true });

    useLocationConsentStore.getState().resetConsent();

    expect(useLocationConsentStore.getState().hasConsented).toBe(false);
  });
});
