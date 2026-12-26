import { Service, inject, signal } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

@Service()
export class PwaService {
  private readonly swUpdate = inject(SwUpdate, { optional: true });

  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private readonly isOnlineSignal = signal<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  private readonly updateAvailableSignal = signal<boolean>(false);
  private readonly canInstallSignal = signal<boolean>(false);

  readonly isOnline = this.isOnlineSignal.asReadonly();
  readonly updateAvailable = this.updateAvailableSignal.asReadonly();
  readonly canInstall = this.canInstallSignal.asReadonly();

  init(): void {
    if (typeof window === 'undefined') {
      return;
    }

    window.addEventListener('online', () => this.isOnlineSignal.set(true));
    window.addEventListener('offline', () => this.isOnlineSignal.set(false));

    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.deferredPrompt = event as BeforeInstallPromptEvent;
      this.canInstallSignal.set(true);
    });

    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      this.canInstallSignal.set(false);
    });

    if (this.swUpdate?.isEnabled) {
      this.swUpdate.versionUpdates
        .pipe(filter((evt): evt is VersionReadyEvent => evt.type === 'VERSION_READY'))
        .subscribe(() => {
          this.updateAvailableSignal.set(true);
          void this.reloadForUpdate();
        });
    }
  }

  async triggerInstall(): Promise<void> {
    if (!this.deferredPrompt) {
      return;
    }
    await this.deferredPrompt.prompt();
    await this.deferredPrompt.userChoice;
    this.deferredPrompt = null;
    this.canInstallSignal.set(false);
  }

  async reloadForUpdate(): Promise<void> {
    if (this.swUpdate?.isEnabled) {
      try {
        await this.swUpdate.activateUpdate();
      } catch {
      }
    }
    if (typeof document !== 'undefined') {
      document.location.reload();
    }
  }
}
