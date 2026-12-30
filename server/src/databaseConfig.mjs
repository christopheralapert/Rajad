import { readFileSync } from 'node:fs';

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
export { local };
export const databaseConfig = { connectionString: url.href, ssl };
