import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';
import { AuthService } from './core/services/auth.service';
import { BackendConfigService } from './core/services/backend-config.service';
import { GameStateService } from './core/services/game-state.service';
import { SoundService } from './core/services/sound.service';
import { CheatsheetsComponent } from './features/cheatsheets/cheatsheets.component';

describe('CyberShield SOC Client', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [AppComponent, CheatsheetsComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
  });

  it('renders the CyberShield SOC shell title and navigation links', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('CyberShield');
    expect(compiled.textContent).toContain('Leaderboard');
    expect(compiled.textContent).toContain('Field Manual');
  });

  it('starts unauthenticated and completes Gmail OTP login flow', async () => {
    const auth = TestBed.inject(AuthService);
    const httpMock = TestBed.inject(HttpTestingController);

    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.user()).toBeNull();

    const loginPromise = auth.login({ identifier: 'alpha@gmail.com', password: 'Password123!' });
    const loginReq = httpMock.expectOne('/api/auth/login');
    expect(loginReq.request.method).toBe('POST');
    loginReq.flush({
      success: true,
      data: {
        requiresOtp: true,
        challengeId: 'ch-123',
        purpose: 'login',
        emailMasked: 'a***a@gmail.com',
        expiresInSeconds: 600,
        resendCooldownSeconds: 30,
        deliveryMode: 'smtp',
      },
    });

    const started = await loginPromise;
    expect(started).toBe(true);
    expect(auth.pendingChallenge()?.challengeId).toBe('ch-123');
    expect(auth.isAuthenticated()).toBe(false);

    const verifyPromise = auth.verifyOtp('654321');
    const verifyReq = httpMock.expectOne('/api/auth/verify-otp');
    expect(verifyReq.request.body).toEqual({ challengeId: 'ch-123', otp: '654321' });
    verifyReq.flush({
      success: true,
      data: {
        token: 'jwt-token-xyz',
        user: {
          id: 'u1',
          username: 'alpha',
          callsign: 'Alpha',
          avatarCode: 'CYBER_SENTINEL',
          xp: 0,
          level: 1,
          rankTitle: 'Tier-1 Recruit',
          stats: {
            missionsPlayed: 0,
            missionsWon: 0,
            totalThreatsNeutralized: 0,
            totalThreatsAttempted: 0,
            bestAccuracy: 0,
            currentStreak: 0,
            bestStreak: 0,
            categoryStats: {
              Phishing: { encountered: 0, neutralized: 0 },
              SQLi: { encountered: 0, neutralized: 0 },
              XSS: { encountered: 0, neutralized: 0 },
              DDoS: { encountered: 0, neutralized: 0 },
              BruteForce: { encountered: 0, neutralized: 0 },
            },
          },
          badges: [],
          lastActiveAt: '2026-12-07T00:00:00.000Z',
        },
      },
    });

    const verified = await verifyPromise;
    expect(verified).toBe(true);
    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.pendingChallenge()).toBeNull();
    httpMock.verify();
  });

  it('allows setting and resetting custom backend origin for mobile APK targets', () => {
    const cfg = TestBed.inject(BackendConfigService);
    expect(cfg.apiBaseUrl()).toBe('/api');
    cfg.setCustomOrigin('http://192.168.1.50:5000/');
    expect(cfg.apiBaseUrl()).toBe('http://192.168.1.50:5000/api');
    expect(cfg.socketUrl()).toBe('http://192.168.1.50:5000');
    cfg.setCustomOrigin('');
    expect(cfg.apiBaseUrl()).toBe('/api');
  });

  it('creates the Defense Field Manual component', () => {
    const fixture = TestBed.createComponent(CheatsheetsComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('SOC Defense Field Manual');
  });

  it('rehydrates active room and wave history cleanly in GameStateService', () => {
    const game = TestBed.inject(GameStateService);
    game.rehydrateFromSnapshot({
      room: {
        matchCode: 'SHD4K9',
        mode: 'solo',
        difficulty: 'Beginner',
        status: 'between_waves',
        hostUserId: 'u1',
        totalWaves: 5,
        wavesCleared: 1,
        currentWaveIndex: 1,
        nodeHealth: { authGateway: 100, coreDatabase: 100, edgeFirewall: 100, mailRelay: 100 },
        globalIntegrity: 100,
        allowHints: false,
        breachSafe: false,
        maxPlayers: 1,
        players: [],
        chatMessages: [],
      },
      wave: null,
      waveHistory: [],
    });
    expect(game.room()?.matchCode).toBe('SHD4K9');
    expect(game.room()?.wavesCleared).toBe(1);
    game.clearSession();
    expect(game.room()).toBeNull();
  });

  it('toggles and persists SoundService audio alert preference', () => {
    const sound = TestBed.inject(SoundService);
    const initial = sound.enabled();
    sound.toggle();
    expect(sound.enabled()).toBe(!initial);
    sound.toggle();
    expect(sound.enabled()).toBe(initial);
  });
});
