import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Server as SocketIOServer } from 'socket.io';
import createApp from './app.js';
import { corsOptions } from './config/cors.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { gameEngine } from './services/gameEngine.js';
import { registerSocSockets } from './sockets/socSocketHandler.js';

export async function startServer(port = env.port) {
  await connectDatabase();

  const app = createApp();
  const httpServer = http.createServer(app);

  const io = new SocketIOServer(httpServer, {
    cors: corsOptions,
    pingInterval: 20000,
    pingTimeout: 25000,
  });

  registerSocSockets(io);

  await new Promise((resolve) => {
    httpServer.listen(port, resolve);
  });

  const address = httpServer.address();
  const activePort = typeof address === 'object' && address ? address.port : port;

  const shutdown = async () => {
    console.log('\n[CyberShield SOC] Shutting down gracefully...');
    gameEngine.shutdown();
    io.close();
    await new Promise((resolve) => httpServer.close(resolve));
    await disconnectDatabase();
    process.exit(0);
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);

  return { app, httpServer, io, port: activePort };
}

let serverlessDbPromise = null;

async function ensureServerlessDatabase(_req, _res, next) {
  try {
    if (!serverlessDbPromise) {
      serverlessDbPromise = connectDatabase().catch((err) => {
        serverlessDbPromise = null;
        throw err;
      });
    }
    await serverlessDbPromise;
    next();
  } catch (err) {
    next(err);
  }
}

const serverlessApp = createApp({ beforeRoutes: ensureServerlessDatabase });

export default serverlessApp;

const isEntrypoint =
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isEntrypoint) {
  startServer().catch((err) => {
    console.error('[CyberShield SOC] Fatal startup failure:', err);
    process.exit(1);
  });
}
