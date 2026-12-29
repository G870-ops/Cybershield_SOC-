import { connectDatabase } from '../src/config/database.js';
import createApp from '../src/app.js';

let dbConnectPromise = null;

async function ensureDatabaseConnected(_req, _res, next) {
  try {
    if (!dbConnectPromise) {
      dbConnectPromise = connectDatabase().catch((err) => {
        dbConnectPromise = null;
        throw err;
      });
    }
    await dbConnectPromise;
    next();
  } catch (err) {
    next(err);
  }
}

const app = createApp({ beforeRoutes: ensureDatabaseConnected });

export default app;
