import 'dotenv/config';
import { databaseConfig } from './databaseConfig.mjs';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';

export const pool = new pg.Pool({
  ...databaseConfig,
  // Three attempts plus backoff take at most about 5.6 seconds.
  connectionTimeoutMillis: 1600,
  query_timeout: 15000,
});

pool.on('error', (err) => {
  console.error('Idle database connection error', err.name);
});

function transientConnectionError(error: unknown) {
  const err = error as NodeJS.ErrnoException;
  return ['ETIMEDOUT', 'ECONNREFUSED', 'ECONNRESET'].includes(err.code ?? '') ||
    /connection timeout|timeout exceeded when trying to connect|timeout expired/i.test(err.message);
}

async function connect() {
  const backoff = [200, 600];
  for (let attempt = 0; ; attempt++) {
    try {
      return await pool.connect();
    } catch (error) {
      if (attempt >= backoff.length || !transientConnectionError(error)) throw error;
      await delay(backoff[attempt]);
    }
  }
}

export async function query<T = any>(text: string, params?: any[]): Promise<T[]> {
  const client = await connect();
  let failure: Error | undefined;
  try {
    const res = await client.query(text, params);
    return res.rows as T[];
  } catch (error) {
    failure = error instanceof Error ? error : new Error('Database query failed');
    throw error;
  } finally {
    client.release(failure);
  }
}
