import { Service, signal } from '@angular/core';

const SOUND_STORAGE_KEY = 'cybershield_soc_sound';

@Service()
export class SoundService {
  private readonly enabledSignal = signal<boolean>(this.readPreference());
  private audioCtx: AudioContext | null = null;

  readonly enabled = this.enabledSignal.asReadonly();

  toggle(): void {
    const next = !this.enabledSignal();
    this.enabledSignal.set(next);
    try {
      localStorage.setItem(SOUND_STORAGE_KEY, next ? '1' : '0');
    } catch {
      
    }
  }

  playIncoming(): void {
    this.tone(440, 0.08, 'sine', 0.04);
  }

  playContained(): void {
    this.tone(523.25, 0.08, 'triangle', 0.05, 0);
    this.tone(659.25, 0.11, 'triangle', 0.05, 0.07);
  }

  playMissed(): void {
    this.tone(220, 0.12, 'sawtooth', 0.04, 0);
    this.tone(164.81, 0.16, 'sawtooth', 0.04, 0.1);
  }

  playVictory(): void {
    this.tone(523.25, 0.1, 'triangle', 0.05, 0);
    this.tone(659.25, 0.1, 'triangle', 0.05, 0.08);
    this.tone(783.99, 0.18, 'triangle', 0.05, 0.16);
  }

  private tone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0
  ): void {
    if (!this.enabledSignal() || typeof window === 'undefined') {
      return;
    }
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) {
      return;
    }

    try {
      if (!this.audioCtx) {
        this.audioCtx = new Ctor();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      const now = this.audioCtx.currentTime + delaySec;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start(now);
      osc.stop(now + durationSec);
    } catch {
      
    }
  }

  private readPreference(): boolean {
    try {
      const saved = localStorage.getItem(SOUND_STORAGE_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  }
}
