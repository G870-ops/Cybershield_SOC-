import { Service, inject, signal } from '@angular/core';
import { Socket, io } from 'socket.io-client';
import { AuthService } from './auth.service';
import { BackendConfigService } from './backend-config.service';

export interface SocketAck<T = unknown> {
  ok: boolean;
  error?: string;
  [key: string]: unknown;
  room?: T;
}

@Service()
export class SocketService {
  private readonly auth = inject(AuthService);
  private readonly backend = inject(BackendConfigService);

  private socket: Socket | null = null;
  private activeToken: string | null = null;
  private readonly listeners = new Map<string, Set<(payload: unknown) => void>>();

  private readonly connectedSignal = signal<boolean>(false);
  private readonly socketErrorSignal = signal<string | null>(null);

  readonly connected = this.connectedSignal.asReadonly();
  readonly socketError = this.socketErrorSignal.asReadonly();

  ensureConnected(): Socket | null {
    const token = this.auth.token();
    if (!token) {
      this.disconnect();
      return null;
    }

    if (this.socket && this.activeToken === token) {
      if (!this.socket.connected) {
        this.socket.connect();
      }
      return this.socket;
    }

    this.disconnect();
    this.activeToken = token;

    const url = this.backend.socketUrl() || undefined;
    this.socket = io(url, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 8,
      reconnectionDelay: 1000,
    });

    this.socket.on('connect', () => {
      this.connectedSignal.set(true);
      this.socketErrorSignal.set(null);
    });

    this.socket.on('disconnect', () => {
      this.connectedSignal.set(false);
    });

    this.socket.on('connect_error', (err) => {
      this.connectedSignal.set(false);
      this.socketErrorSignal.set(err.message || 'Unable to establish SOC telemetry link');
    });

    for (const [eventName, callbacks] of this.listeners.entries()) {
      for (const cb of callbacks) {
        this.socket.on(eventName, cb);
      }
    }

    return this.socket;
  }

  on<T>(eventName: string, callback: (payload: T) => void): () => void {
    const wrapped = callback as (payload: unknown) => void;
    let bucket = this.listeners.get(eventName);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(eventName, bucket);
    }
    bucket.add(wrapped);

    if (this.socket) {
      this.socket.on(eventName, wrapped);
    }

    return () => {
      bucket?.delete(wrapped);
      this.socket?.off(eventName, wrapped);
    };
  }

  emitAck<TResponse extends { ok: boolean; error?: string }>(
    eventName: string,
    payload: Record<string, unknown> = {}
  ): Promise<TResponse> {
    const sock = this.ensureConnected();
    if (!sock) {
      return Promise.reject(new Error('Operator session is not authenticated'));
    }

    return new Promise<TResponse>((resolve, reject) => {
      const send = () => {
        sock.timeout(10000).emit(eventName, payload, (err: Error | null, response: TResponse) => {
          if (err) {
            reject(new Error('SOC server acknowledgement timed out'));
            return;
          }
          if (!response?.ok) {
            reject(new Error(response?.error || 'Command rejected by SOC server'));
            return;
          }
          resolve(response);
        });
      };

      if (sock.connected) {
        send();
      } else {
        const timer = setTimeout(() => {
          sock.off('connect', onConnect);
          sock.off('connect_error', onError);
          reject(new Error('Real-time WebSocket connection is unavailable on this server'));
        }, 4000);

        const onConnect = () => {
          clearTimeout(timer);
          sock.off('connect_error', onError);
          send();
        };

        const onError = () => {
          clearTimeout(timer);
          sock.off('connect', onConnect);
          reject(new Error('Real-time WebSocket connection is unavailable on this server'));
        };

        sock.once('connect', onConnect);
        sock.once('connect_error', onError);
      }
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    this.activeToken = null;
    this.connectedSignal.set(false);
  }
}
