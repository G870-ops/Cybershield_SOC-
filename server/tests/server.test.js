import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

process.env.NODE_ENV = 'test';

const { disconnectDatabase } = await import('../src/config/database.js');
const { startServer } = await import('../src/server.js');
const { CURATED_INCIDENTS } = await import('../src/services/curatedIncidents.js');
const { SocGameEngine } = await import('../src/services/gameEngine.js');
const { clearTestOutbox, getLastTestOtp } = await import('../src/services/mailerService.js');
const {
  authenticateUser,
  registerUser,
  resetDevStoreForTests,
} = await import('../src/services/persistenceService.js');

describe('CyberShield SOC API & Authoritative Game Engine', () => {
  let baseUrl = '';
  let httpServer = null;
  let io = null;

  before(async () => {
    resetDevStoreForTests();
    clearTestOutbox();
    const started = await startServer(0);
    httpServer = started.httpServer;
    io = started.io;
    baseUrl = `http://127.0.0.1:${started.port}`;
  });

  after(async () => {
    io?.close();
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    await disconnectDatabase();
  });

  async function loginViaOtp(identifier, password, emailForOtp) {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    });
    assert.equal(loginRes.status, 200);
    const loginJson = await loginRes.json();
    assert.equal(loginJson.data.requiresOtp, true);
    assert.equal(loginJson.data.purpose, 'login');

    const captured = getLastTestOtp(emailForOtp);
    assert.ok(captured?.otp);

    const verifyRes = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeId: loginJson.data.challengeId,
        otp: captured.otp,
      }),
    });
    assert.equal(verifyRes.status, 200);
    return (await verifyRes.json()).data;
  }

  it('serves health and cheatsheet catalog endpoints', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.success, true);
    assert.equal(healthJson.data.status, 'ok');
    assert.equal(healthJson.data.environment, 'test');

    const sheetsRes = await fetch(`${baseUrl}/api/cheatsheets`);
    assert.equal(sheetsRes.status, 200);
    const sheetsJson = await sheetsRes.json();
    assert.equal(sheetsJson.data.cheatsheets.length, 5);
    assert.equal(sheetsJson.data.socNodes.length, 4);
  });

  it('enforces Gmail OTP on register, login, forgot-password, and updates profile', async () => {
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'sentinel_alpha',
        email: 'alpha@gmail.com',
        password: 'StrongPassword123!',
        callsign: 'Alpha-One',
        avatarCode: 'NET_RUNNER',
      }),
    });
    assert.equal(regRes.status, 202);
    const regChallenge = (await regRes.json()).data;
    assert.equal(regChallenge.requiresOtp, true);
    assert.equal(regChallenge.purpose, 'register');

    const regOtp = getLastTestOtp('alpha@gmail.com');
    assert.ok(regOtp?.otp);

    const wrongOtpRes = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeId: regChallenge.challengeId,
        otp: '000000',
      }),
    });
    assert.equal(wrongOtpRes.status, 400);

    const verifyRegRes = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeId: regChallenge.challengeId,
        otp: regOtp.otp,
      }),
    });
    assert.equal(verifyRegRes.status, 201);
    const verifiedReg = (await verifyRegRes.json()).data;
    assert.ok(verifiedReg.token);
    assert.equal(verifiedReg.user.callsign, 'Alpha-One');
    assert.equal(verifiedReg.user.emailVerified, true);

    const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'sentinel_alpha',
        email: 'alpha@gmail.com',
        password: 'StrongPassword123!',
      }),
    });
    assert.equal(dupRes.status, 409);

    const unauthRes = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(unauthRes.status, 401);

    const authSession = await loginViaOtp('sentinel_alpha', 'StrongPassword123!', 'alpha@gmail.com');
    const token = authSession.token;
    assert.ok(token);

    const patchRes = await fetch(`${baseUrl}/api/auth/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ callsign: 'Omega-Lead', avatarCode: 'ZERO_DAY_HUNTER' }),
    });
    assert.equal(patchRes.status, 200);
    const patchJson = await patchRes.json();
    assert.equal(patchJson.data.user.callsign, 'Omega-Lead');
    assert.equal(patchJson.data.user.avatarCode, 'ZERO_DAY_HUNTER');

    const badPwdRes = await fetch(`${baseUrl}/api/auth/password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        currentPassword: 'WrongPassword!',
        newPassword: 'UpdatedPassword456!',
      }),
    });
    assert.equal(badPwdRes.status, 401);

    const okPwdRes = await fetch(`${baseUrl}/api/auth/password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        currentPassword: 'StrongPassword123!',
        newPassword: 'UpdatedPassword456!',
      }),
    });
    assert.equal(okPwdRes.status, 200);

    const forgotRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'alpha@gmail.com' }),
    });
    assert.equal(forgotRes.status, 200);
    const forgotChallenge = (await forgotRes.json()).data;
    assert.equal(forgotChallenge.purpose, 'forgot-password');

    const resetOtp = getLastTestOtp('alpha@gmail.com');
    assert.ok(resetOtp?.otp);

    const resetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeId: forgotChallenge.challengeId,
        otp: resetOtp.otp,
        newPassword: 'StrongPassword123!',
      }),
    });
    assert.equal(resetRes.status, 200);

    const postResetLogin = await loginViaOtp('alpha@gmail.com', 'StrongPassword123!', 'alpha@gmail.com');
    assert.ok(postResetLogin.token);
  });

  it('completes a full Solo match without leaking answers and records XP, badges, history, and leaderboard', async () => {
    const user = await authenticateUser({
      identifier: 'sentinel_alpha',
      password: 'StrongPassword123!',
    });
    const profile = user.toAuthProfile();

    const engine = new SocGameEngine();
    const emittedEvents = [];
    engine.setEmitter((code, eventName, payload) => {
      emittedEvents.push({ code, eventName, payload });
    });

    const room = engine.createRoom({ user: profile, mode: 'solo', difficulty: 'Beginner' });
    assert.equal(room.totalWaves, 5);

    const started = await engine.startMatch({ matchCode: room.matchCode, userId: profile.id });
    assert.ok(started.wave);
    assert.equal('correctActionId' in started.wave, false);
    assert.equal('aiExplanation' in started.wave, false);

    for (let waveNum = 1; waveNum <= room.totalWaves; waveNum += 1) {
      const internalRoom = engine.getRoomOrThrow(room.matchCode);
      const activeWave = internalRoom.currentWave;
      assert.equal(activeWave.waveNumber, waveNum);

      const resolved = await engine.submitWaveAction({
        matchCode: room.matchCode,
        userId: profile.id,
        waveNumber: waveNum,
        actionId: activeWave.correctActionId,
      });
      assert.equal(resolved.isCorrect, true);

      if (waveNum < room.totalWaves) {
        await engine.advanceWave({ matchCode: room.matchCode, userId: profile.id });
      }
    }

    const endedEvt = emittedEvents.find((e) => e.eventName === 'match:ended');
    assert.ok(endedEvt);
    assert.equal(endedEvt.payload.outcome, 'victory');
    assert.equal(endedEvt.payload.finalIntegrity, 100);
    assert.equal(endedEvt.payload.wavesCleared, 5);

    const updatedPlayer = endedEvt.payload.players[0];
    assert.ok(updatedPlayer.xpEarned > 200);
    const unlockedIds = updatedPlayer.unlockedBadges.map((b) => b.badgeId);
    assert.ok(unlockedIds.includes('FIRST_WATCH'));
    assert.ok(unlockedIds.includes('ZERO_BREACH'));
    assert.ok(unlockedIds.includes('IRON_PERIMETER'));

    const lbRes = await fetch(`${baseUrl}/api/leaderboard`);
    const lbJson = await lbRes.json();
    assert.equal(lbJson.data.entries[0].username, 'sentinel_alpha');
    assert.ok(lbJson.data.entries[0].xp > 0);

    const authData = await loginViaOtp('sentinel_alpha', 'StrongPassword123!', 'alpha@gmail.com');

    const histRes = await fetch(`${baseUrl}/api/matches/history`, {
      headers: { Authorization: `Bearer ${authData.token}` },
    });
    assert.equal(histRes.status, 200);
    const histJson = await histRes.json();
    assert.equal(histJson.data.items.length, 1);
    assert.equal(histJson.data.items[0].matchCode, room.matchCode);

    const detailRes = await fetch(`${baseUrl}/api/matches/${room.matchCode}`, {
      headers: { Authorization: `Bearer ${authData.token}` },
    });
    assert.equal(detailRes.status, 200);
    const detailJson = await detailRes.json();
    assert.equal(detailJson.data.match.waveLogs.length, 5);

    engine.shutdown();
  });

  it('supports multiplayer Squad rooms and breach-safe Zen mode', async () => {
    const player2 = await registerUser({
      username: 'packet_bravo',
      email: 'bravo@gmail.com',
      password: 'StrongPassword123!',
      callsign: 'Bravo-Two',
    });
    const host = await authenticateUser({
      identifier: 'sentinel_alpha',
      password: 'StrongPassword123!',
    });

    const engine = new SocGameEngine();
    const squadRoom = engine.createRoom({
      user: host.toAuthProfile(),
      mode: 'squad',
      difficulty: 'Intermediate',
    });
    const joined = engine.joinRoom({
      matchCode: squadRoom.matchCode,
      user: player2.toAuthProfile(),
    });
    assert.equal(joined.players.length, 2);

    const chatMsg = engine.postSquadChat({
      matchCode: squadRoom.matchCode,
      userId: player2.id,
      message: 'Covering Core Database telemetry.',
    });
    assert.equal(chatMsg.callsign, 'Bravo-Two');

    await engine.startMatch({ matchCode: squadRoom.matchCode, userId: host.id });
    const hint = engine.requestHint({
      matchCode: squadRoom.matchCode,
      userId: player2.id,
      waveNumber: 1,
    });
    assert.ok(hint.hint.length > 10);

    await engine.abortMatch({ matchCode: squadRoom.matchCode, userId: host.id });

    const zenRoom = engine.createRoom({
      user: host.toAuthProfile(),
      mode: 'zen',
      difficulty: 'Advanced',
    });
    await engine.startMatch({ matchCode: zenRoom.matchCode, userId: host.id });

    for (let waveNum = 1; waveNum <= zenRoom.totalWaves; waveNum += 1) {
      const internal = engine.getRoomOrThrow(zenRoom.matchCode);
      const wrongOpt = internal.currentWave.options.find(
        (o) => o.id !== internal.currentWave.correctActionId
      );
      const res = await engine.submitWaveAction({
        matchCode: zenRoom.matchCode,
        userId: host.id,
        waveNumber: waveNum,
        actionId: wrongOpt.id,
      });
      assert.equal(res.isCorrect, false);
      assert.ok(res.globalIntegrity >= 25);

      if (waveNum < zenRoom.totalWaves) {
        await engine.advanceWave({ matchCode: zenRoom.matchCode, userId: host.id });
      }
    }

    assert.ok(CURATED_INCIDENTS.length >= 20);
    engine.shutdown();
  });

  it('locks waves to the requested focusVector when specified', async () => {
    const user = await authenticateUser({
      identifier: 'sentinel_alpha',
      password: 'StrongPassword123!',
    });

    const engine = new SocGameEngine();
    const room = engine.createRoom({
      user: user.toAuthProfile(),
      mode: 'zen',
      difficulty: 'Beginner',
      focusVector: 'SQLi',
    });
    assert.equal(room.focusVector, 'SQLi');

    const started = await engine.startMatch({
      matchCode: room.matchCode,
      userId: user.id,
    });
    assert.equal(started.wave.attackType, 'SQLi');

    await engine.abortMatch({ matchCode: room.matchCode, userId: user.id });
    engine.shutdown();
  });
});
