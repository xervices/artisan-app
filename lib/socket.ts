import { BASE_URL } from '@/api/client';
import { io } from 'socket.io-client';

export const socket = io(BASE_URL, {
  // websocket-only has no fallback when the initial upgrade handshake hiccups on a flaky
  // mobile connection (NAT, weak wifi, cellular handoff).
  transports: ['polling', 'websocket'],
});
