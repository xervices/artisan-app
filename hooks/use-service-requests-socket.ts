import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import type {
  ServiceRequestsClientToServerEvents,
  ServiceRequestsServerToClientEvents,
  ServiceRequestData,
} from './types';
import { BASE_URL } from '@/api/client';

// Assuming base URL from environment or constant
const SOCKET_URL = BASE_URL; // Make sure this matches your server
type ServiceRequestSocket = Socket<
  ServiceRequestsServerToClientEvents,
  ServiceRequestsClientToServerEvents
>;
interface UseServiceRequestsOptions {
  artisanId?: string; // If provided, auto-registers on connect
  autoConnect?: boolean;
}
export const useServiceRequestsSocket = ({
  artisanId,
  autoConnect = true,
}: UseServiceRequestsOptions = {}) => {
  const socketRef = useRef<ServiceRequestSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [requests, setRequests] = useState<ServiceRequestData[]>([]);
  useEffect(() => {
    if (!autoConnect) return;

    // Helper function to register artisan
    const registerArtisan = (socket: ServiceRequestSocket) => {
      if (artisanId) {
        socket.emit('register_artisan', { artisanId }, (response) => {
          if (response.success) {
            console.log(`Registered artisan ${artisanId} for service request updates`);
          } else {
            console.error(`Failed to register artisan ${artisanId}`);
          }
        });
      }
    };

    // Connect to the specific namespace
    const socket: ServiceRequestSocket = io(`${SOCKET_URL}/service-requests`, {
      // websocket-only has no fallback when the initial upgrade handshake hiccups on a
      // flaky mobile connection (NAT, weak wifi, cellular handoff).
      transports: ['polling', 'websocket'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('Connected to /service-requests');
      setIsConnected(true);
      // Auto-register on connect (and reconnect)
      registerArtisan(socket);
    });

    socket.on('disconnect', (reason) => {
      console.log('Disconnected from /service-requests:', reason);
      setIsConnected(false);
    });

    socket.on('connect_error', (error) => {
      console.error('Connection error on /service-requests:', error.message);
    });

    socket.on('service_request:new', (event) => {
      console.log('New Service Request:', event);
      // A re-notified artisan (e.g. rejected, then the customer "Keep Searching"-es the same
      // request again) can receive this event a second time for the SAME request id. Replace
      // the existing entry in place instead of appending, or it renders twice, stacked.
      setRequests((prev) => {
        const index = prev.findIndex((r) => r.id === event.data.id);
        if (index === -1) return [...prev, event.data];
        const next = [...prev];
        next[index] = event.data;
        return next;
      });
    });

    socket.on('service_request:cancelled', (event) => {
      console.log('Service Request Cancelled:', event);
      setRequests((prev) => prev.filter((req) => req.id !== event.data.serviceRequestId));
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [artisanId, autoConnect]);
  // Helper actions
  const joinCategory = (categoryId: string) => {
    socketRef.current?.emit('join_category', { categoryId });
  };
  const leaveCategory = (categoryId: string) => {
    socketRef.current?.emit('leave_category', { categoryId });
  };
  const removeRequest = (requestId: string) => {
    setRequests((prev) => prev.filter((req) => req.id !== requestId));
  };
  return {
    socket: socketRef.current,
    isConnected,
    requests,
    joinCategory,
    leaveCategory,
    removeRequest,
  };
};
