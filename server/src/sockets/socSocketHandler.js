import { extractBearerToken, verifyAccessToken } from '../middleware/auth.middleware.js';
import { gameEngine } from '../services/gameEngine.js';
import { findUserById } from '../services/persistenceService.js';

function respondAck(ack, payload) {
  if (typeof ack === 'function') {
    ack(payload);
  }
}

function withAck(handler) {
  return async (data = {}, ack) => {
    try {
      const payload = await handler(data);
      respondAck(ack, { ok: true, ...payload });
    } catch (err) {
      respondAck(ack, { ok: false, error: err.message });
    }
  };
}

export function registerSocSockets(io) {
  gameEngine.setEmitter((matchCode, eventName, payload) => {
    io.to(`room:${matchCode}`).emit(eventName, payload);
  });

  io.use(async (socket, next) => {
    try {
      const authToken =
        socket.handshake.auth?.token ||
        extractBearerToken(socket.handshake.headers?.authorization);

      if (!authToken) {
        return next(new Error('Unauthorized: JWT token missing'));
      }

      const decoded = verifyAccessToken(authToken);
      const user = await findUserById(decoded.sub);
      if (!user) {
        return next(new Error('Unauthorized: Operator record not found'));
      }

      socket.data.user = user.toAuthProfile ? user.toAuthProfile() : user;
      next();
    } catch {
      next(new Error('Unauthorized: Invalid or expired session token'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    const userId = String(user.id);

    const activeSnapshot = gameEngine.getRoomSnapshotForUser(userId);
    if (activeSnapshot) {
      socket.join(`room:${activeSnapshot.room.matchCode}`);
      gameEngine.setPlayerConnection({ userId, connected: true });
      socket.emit('room:rehydrated', activeSnapshot);
    }

    socket.on(
      'room:create',
      withAck((data) => {
        const room = gameEngine.createRoom({
          user,
          mode: data.mode,
          difficulty: data.difficulty,
          focusVector: data.focusVector,
        });
        socket.join(`room:${room.matchCode}`);
        socket.emit('room:state', room);
        return { room };
      })
    );

    socket.on(
      'room:join',
      withAck((data) => {
        const room = gameEngine.joinRoom({ matchCode: data.matchCode, user });
        socket.join(`room:${room.matchCode}`);
        const snapshot = gameEngine.getRoomSnapshotForUser(userId);
        return { room, wave: snapshot?.wave || null };
      })
    );

    socket.on(
      'room:ready',
      withAck((data) => {
        const room = gameEngine.setPlayerReady({
          matchCode: data.matchCode,
          userId,
          ready: data.ready,
        });
        return { room };
      })
    );

    socket.on(
      'room:leave',
      withAck((data) => {
        const code = String(data.matchCode || '').trim().toUpperCase();
        const room = gameEngine.leaveRoom({ matchCode: code, userId });
        if (code) {
          socket.leave(`room:${code}`);
        }
        return { room };
      })
    );

    socket.on('match:start', async (data = {}, ack) => {
      try {
        const result = await gameEngine.startMatch({ matchCode: data.matchCode, userId });
        respondAck(ack, { ok: true, ...result });
      } catch (err) {
        socket.emit('room:error', { message: err.message, code: 'START_FAILED' });
        respondAck(ack, { ok: false, error: err.message });
      }
    });

    socket.on(
      'wave:submit',
      withAck(async (data) => {
        const result = await gameEngine.submitWaveAction({
          matchCode: data.matchCode,
          userId,
          waveNumber: data.waveNumber,
          actionId: data.actionId,
        });
        return { result };
      })
    );

    socket.on(
      'wave:advance',
      withAck(async (data) => {
        const wave = await gameEngine.advanceWave({ matchCode: data.matchCode, userId });
        return { wave };
      })
    );

    socket.on(
      'wave:hint',
      withAck((data) => gameEngine.requestHint({
        matchCode: data.matchCode,
        userId,
        waveNumber: data.waveNumber,
      }))
    );

    socket.on(
      'squad:chat',
      withAck((data) => ({
        entry: gameEngine.postSquadChat({
          matchCode: data.matchCode,
          userId,
          message: data.message,
        }),
      }))
    );

    socket.on(
      'match:abort',
      withAck(async (data) => ({
        result: await gameEngine.abortMatch({ matchCode: data.matchCode, userId }),
      }))
    );

    socket.on('disconnect', () => {
      gameEngine.setPlayerConnection({ userId, connected: false });
    });
  });
}
