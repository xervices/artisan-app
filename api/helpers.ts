import { toast } from 'sonner-native';
import { paths } from './schema';

export type RequestBody<T extends keyof paths, M extends keyof paths[T]> = paths[T][M] extends {
  requestBody?: { content: { 'application/json': infer B } };
}
  ? B
  : never;

export type ResponseData<T extends keyof paths, M extends keyof paths[T]> = paths[T][M] extends {
  responses: { 200: { content: { 'application/json': infer R } } };
}
  ? R
  : never;

export const showErrorMessage = (message: string) => {
  return toast.error(message);
};

export const showSuccessMessage = (message: string) => {
  return toast.success(message);
};

// openapi-fetch generates a distinct error response shape per endpoint (most
// have `{ message }`, some — like /api/health — don't). `unknown` here lets
// every endpoint's generated type flow in; the shape is checked at runtime.
export function getErrorMessage(error: unknown, fallback = 'An error occurred'): string {
  const message =
    error && typeof error === 'object' && 'message' in error
      ? (error as { message?: string | string[] }).message
      : undefined;

  if (!message) return fallback;

  if (Array.isArray(message)) {
    return message.join(', ');
  }

  return message;
}

/**
 * Unwraps an openapi-fetch `{ data, error }` result for use inside a React
 * Query `queryFn`. Throws instead of letting `data` silently come back
 * undefined — React Query rejects a queryFn that resolves to undefined
 * ("Query data cannot be undefined"), which otherwise surfaces as an
 * uncaught crash rather than a normal query error state.
 */
export function unwrapQueryData<T>(
  result: { data?: T; error?: unknown },
  fallback = 'An error occurred'
): T {
  if (result.error) {
    throw new Error(getErrorMessage(result.error, fallback));
  }

  if (result.data === undefined) {
    throw new Error(fallback);
  }

  return result.data;
}
