import mongoose from 'mongoose';
import { env } from './env.js';

let databaseMode = 'disconnected';

export function isMongoConnected() {
  return mongoose.connection.readyState === 1;
}

export function getDatabaseMode() {
  return isMongoConnected() ? 'mongodb' : databaseMode;
}

export async function connectDatabase() {
  if (isMongoConnected()) {
    databaseMode = 'mongodb';
    return { connected: true, mode: databaseMode };
  }
  if (!env.mongoUri) {
    if (env.isProd) {
      throw new Error('MONGODB_URI is required in production mode.');
    }
    databaseMode = 'local-fallback';
    console.warn(
      ' MONGODB_URI is not configured; using local JSON dev persistence in server/.data/dev-store.json'
    );
    return { connected: false, mode: databaseMode };
  }

  try {
    await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    databaseMode = 'mongodb';
    console.log(' Connected to MongoDB successfully');
    return { connected: true, mode: databaseMode };
  } catch (error) {
    if (env.isProd) {
      throw error;
    }
    databaseMode = 'local-fallback';
    console.warn(
      ` MongoDB unreachable (${error.message}); falling back to local dev persistence`
    );
    return { connected: false, mode: databaseMode };
  }
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  databaseMode = 'disconnected';
}
