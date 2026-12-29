import { connectDatabase } from '../src/config/database.js';
import createApp from '../src/app.js';

const app = createApp();
let dbConnectPromise = null;

async function ensureDatabaseConnected() {
  if (!dbConnectPromise) {
    dbConnectPromise = connectDatabase().catch((err) => {
      dbConnectPromise = null;
      throw err;
    });
  }
  return dbConnectPromise;
}

export default async function handler(req, res) {
  await ensureDatabaseConnected();
  return app(req, res);
}
