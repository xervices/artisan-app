export interface NotificationData {
  id: string;
  /** Server NotificationType value, e.g. 'payment_received', 'job_cancelled' */
  type: string;
  title: string;
  message: string;
  referenceType: string;
  referenceId: string;
  isRead: boolean;
  createdAt: string;
}

export interface NewNotificationEvent {
  type: 'NEW_NOTIFICATION';
  data: NotificationData;
  timestamp: string;
}

export interface NotificationReadEvent {
  type: 'NOTIFICATION_READ';
  data: {
    notificationIds: string[];
  };
  timestamp: string;
}

export interface NotificationCountEvent {
  type: 'UNREAD_COUNT';
  data: {
    unreadCount: number;
  };
  timestamp: string;
}

export interface NotificationServerToClientEvents {
  'notification:new': (event: NewNotificationEvent) => void;
  'notification:read': (event: NotificationReadEvent) => void;
  'notification:count': (event: NotificationCountEvent) => void;
  connected: (event: {
    connectionId: string;
    userId: string;
    room: string;
    timestamp: string;
  }) => void;
  error: (event: { message: string }) => void;
}

export interface NotificationClientToServerEvents {
  register: () => void;
  mark_read: (data: { notificationIds: string[] }) => void;
  get_unread_count: () => void;
}
