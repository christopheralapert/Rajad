import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');

const url = new URL(process.env.DATABASE_URL);
const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.searchParams.get('host') ?? url.hostname);
const mode = process.env.DB_SSL || (local ? 'disable' : undefined);

function databaseSsl() {
  if (!mode) {
    console.warn('DB_SSL unset for non-local database. Retaining connection defaults. Set DB_SSL explicitly.');
    // Retain pg's TLS selection, enforcing verification whenever TLS is used.
    const params = url.searchParams;
    if (['prefer', 'require', 'verify-ca', 'no-verify'].includes(params.get('sslmode') ?? '')) {
      params.set('sslmode', 'verify-full');
    }
    if (params.get('ssl') === 'no-verify') params.set('ssl', 'true');
    return process.env.PGSSLMODE === 'no-verify' ? { rejectUnauthorized: true } : undefined;
  }
  // pg parses the URL last and replaces the entire SSL object if these are present.
  for (const key of ['sslmode', 'ssl', 'sslrootcert', 'sslcert', 'sslkey']) url.searchParams.delete(key);
  if (mode === 'disable') return false;
  if (mode !== 'verify') throw new Error('DB_SSL must be disable or verify');
  const ca = process.env.DB_SSL_CA?.replace(/\\n/g, '\n') ||
    (process.env.DB_SSL_CA_FILE ? readFileSync(process.env.DB_SSL_CA_FILE, 'utf8') : undefined);
  return { rejectUnauthorized: true, ca };
}

const ssl = databaseSsl();
export const pool = new pg.Pool({
  connectionString: url.href,
  ssl,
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
