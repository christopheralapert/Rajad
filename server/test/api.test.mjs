import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { after, before, test } from 'node:test';

let api, database, pool, base;

before(async () => {
  // Accept the connection but never complete the PostgreSQL handshake.
  database = createServer((socket) => socket.resume()).listen(0, '127.0.0.1');
  await once(database, 'listening');
  process.env.DATABASE_URL = `postgres://127.0.0.1:${database.address().port}/test`;
  const { app } = await import('../src/app.ts');
  ({ pool } = await import('../src/db.ts'));
  api = app.listen(0, '127.0.0.1');
  await once(api, 'listening');
  base = `http://127.0.0.1:${api.address().port}/api`;
});

after(async () => {
  api?.close();
  database?.close();
  await pool?.end();
});

async function checkError(path, status, init = {}, timeout = 1500) {
  const response = await fetch(base + path, { ...init, signal: AbortSignal.timeout(timeout) });
  assert.equal(response.status, status);
  assert.match(response.headers.get('content-type'), /application\/json/);
  const body = await response.json();
  assert.equal(typeof body.error, 'string');
  return body;
}

test('invalid track IDs return immediately on both routes', async () => {
  await checkError('/tracks/abc', 400);
  await checkError('/tracks/abc/preview.svg', 400);
});

test('unknown API paths return JSON', () => checkError('/nope', 404));

test('body parser errors keep their status', async () => {
  const post = { method: 'POST', headers: { 'Content-Type': 'application/json' } };
  await checkError('/reviews', 400, { ...post, body: '{' });
  await checkError('/reviews', 413, { ...post, body: ' '.repeat(2 ** 21 + 1) });
});

test('a stalled database connection returns a generic 500 within six seconds', async () => {
  const body = await checkError('/tracks', 500, {}, 6000);
  assert.deepEqual(body, { error: 'Internal server error' });
});
