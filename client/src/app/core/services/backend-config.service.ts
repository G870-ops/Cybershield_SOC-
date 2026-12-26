import { Service, computed, signal } from '@angular/core';
import { environment } from '../../../environments/environment';

const SERVER_URL_STORAGE_KEY = 'cybershield_soc_server_url';

function detectNativeCapacitor(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  if (typeof win.Capacitor?.isNativePlatform === 'function') {
    return Boolean(win.Capacitor.isNativePlatform());
  }
  return window.location.protocol === 'capacitor:';
}

function normalizeOrigin(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

@Service()
export class BackendConfigService {
  readonly isNativeMobile = detectNativeCapacitor();

  private readonly customOriginSignal = signal<string>(this.readInitialOrigin());

  readonly customOrigin = this.customOriginSignal.asReadonly();

  readonly apiBaseUrl = computed(() => {
    const custom = this.customOriginSignal();
    if (custom) {
      return `${custom}/api`;
    }
    if (this.isNativeMobile) {
      return 'http://10.0.2.2:5000/api';
    }
    return environment.apiBaseUrl;
  });

  readonly socketUrl = computed(() => {
    const custom = this.customOriginSignal();
    if (custom) {
      return custom;
    }
    if (this.isNativeMobile) {
      return 'http://10.0.2.2:5000';
    }
    return environment.socketUrl;
  });

  setCustomOrigin(url: string): void {
    const normalized = normalizeOrigin(url);
    this.customOriginSignal.set(normalized);
    try {
      if (normalized) {
        localStorage.setItem(SERVER_URL_STORAGE_KEY, normalized);
      } else {
        localStorage.removeItem(SERVER_URL_STORAGE_KEY);
      }
    } catch {
    }
  }

  private readInitialOrigin(): string {
    try {
      return normalizeOrigin(localStorage.getItem(SERVER_URL_STORAGE_KEY) || '');
    } catch {
      return '';
    }
  }
}
