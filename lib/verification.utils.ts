import type { useCameraPermissions } from 'expo-camera';

// Derived from expo-camera's own hook return type rather than importing
// expo-modules-core directly — the latter is only a transitive dependency
// here (pnpm won't resolve it as a direct import).
type CameraPermissionResponse = NonNullable<ReturnType<typeof useCameraPermissions>[0]>;

export type CameraPermissionAction =
  | { kind: 'proceed' }
  | { kind: 'request' }
  | { kind: 'blocked' };

/**
 * Strips everything but digits so pasted values like "123 4567 8901" still work.
 */
export function normalizeNin(input: string): string {
  return input.replace(/\D/g, '').slice(0, 11);
}

export function isValidNin(nin: string): boolean {
  return /^\d{11}$/.test(nin);
}

/**
 * Decides what to do before opening the verification WebView, based on
 * the current camera permission state.
 *
 * This exists because the WebView's own getUserMedia request has no good way
 * to surface a "permanently denied" (canAskAgain: false) state to the user —
 * on Android especially, the OS just silently never grants camera access and
 * the selfie/liveness step hangs with no feedback. Checking up front lets us
 * route that case to Settings instead of opening a widget that can't work.
 */
export function decideCameraPermissionAction(
  permission: Pick<CameraPermissionResponse, 'granted' | 'canAskAgain'> | null | undefined
): CameraPermissionAction {
  if (!permission) return { kind: 'request' };
  if (permission.granted) return { kind: 'proceed' };
  if (permission.canAskAgain) return { kind: 'request' };
  return { kind: 'blocked' };
}
