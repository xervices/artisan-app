import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';

/**
 * Opens the relevant screen when the artisan taps a push notification.
 * Must be mounted inside the logged-in navigator so the target route exists —
 * useLastNotificationResponse also covers taps that cold-started the app.
 */
export function usePushNotificationNavigation() {
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) {
      return;
    }

    const { type, referenceId } = (response.notification.request.content.data ?? {}) as {
      type?: string;
      referenceId?: string;
    };

    // Clear so the same tap isn't handled again when this layout remounts
    Notifications.clearLastNotificationResponse();

    if (type === 'payment_received' && referenceId) {
      router.navigate({ pathname: '/ongoing', params: { id: referenceId } });
    }
  }, [response]);
}
