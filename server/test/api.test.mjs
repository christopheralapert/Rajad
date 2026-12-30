import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { after, before, beforeEach, mock, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

let api, pool, base, query, writeFile;
const trackId = '00000000-0000-4000-8000-000000000001';

before(async () => {
  Object.assign(process.env, {
    DOTENV_CONFIG_PATH: 'test/.env.disabled',
    DATABASE_URL: 'postgres://127.0.0.1/test',
    DB_SSL: 'disable',
    NODE_ENV: 'test',
    REVIEW_MODERATION: 'false',
    SUPABASE_URL: '',
    SUPABASE_SERVICE_ROLE_KEY: '',
  });
  const { app } = await import('../src/app.ts');
  ({ pool } = await import('../src/db.ts'));
  mock.method(pool, 'connect', async () => ({ query, release() {} }));
  mock.method(fs, 'mkdir', async () => {});
  writeFile = mock.method(fs, 'writeFile', async () => {});
  syncBuiltinESMExports();
  api = app.listen(0, '127.0.0.1');
  await once(api, 'listening');
  base = `http://127.0.0.1:${api.address().port}/api`;
});

beforeEach(() => {
  query = mock.fn(async (sql) => ({
    rows: sql.includes('pg_attribute') ? [{ present: true }] : [],
  }));
  writeFile.mock.resetCalls();
});

after(async () => {
  api?.close();
  mock.restoreAll();
  syncBuiltinESMExports();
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
  assert.equal(query.mock.callCount(), 0);
});

test('unknown API paths return JSON', () => checkError('/nope', 404));

test('body parser errors keep their status', async () => {
  const post = reviewPost({}, '192.0.2.1');
  await checkError('/reviews', 400, { ...post, body: '{' });
  await checkError('/reviews', 413, { ...post, body: ' '.repeat(2 ** 21 + 1) });
});

test('a stalled database connection returns a generic 500 within six seconds', async (t) => {
  t.mock.method(console, 'error', () => {});
  const connect = t.mock.method(pool, 'connect', async () => {
    await delay(pool.options.connectionTimeoutMillis);
    throw new Error('connection timeout');
  });
  const body = await checkError('/tracks', 500, {}, 6000);
  assert.deepEqual(body, { error: 'Internal server error' });
  assert.equal(connect.mock.callCount(), 3);
});

test('an unknown track ID returns 404', async () => {
  await checkError('/tracks/' + trackId, 404);
  assert.deepEqual(query.mock.calls.at(-1).arguments[1], [trackId]);
});

test('query errors do not expose database details', async (t) => {
  t.mock.method(console, 'error', () => {});
  query.mock.mockImplementation(async () => { throw new Error('private database details'); });
  assert.deepEqual(await checkError('/tracks/' + trackId, 500), { error: 'Internal server error' });
});

const review = { track_id: trackId, user_name: 'Test', rating: 4, comment: 'Test' };

function reviewPost(fields, ip = '192.0.2.2') {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
    body: JSON.stringify({ ...review, ...fields }),
  };
}

for (const fields of [{ rating: 6 }, { images: ['https://example.invalid/image.png'] }]) {
  const field = Object.keys(fields)[0];
  test(`reviews reject invalid ${field} before querying`, async () => {
    const body = await checkError('/reviews', 400, reviewPost(fields));
    assert.ok(body.details.fieldErrors[field].length);
    assert.equal(query.mock.callCount(), 0);
  });
}

test('the honeypot acknowledges a review without saving it', async () => {
  const response = await fetch(base + '/reviews', reviewPost({ website: 'spam' }));
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { review: null, track: null, status: 'approved' });
  assert.equal(query.mock.callCount(), 0);
});

test('a valid review is inserted and returned with updated stats', async () => {
  const stats = { id: trackId, review_count: 1, avg_rating: 4 };
  query.mock.mockImplementation(async (sql, params) => {
    if (sql.includes('pg_attribute')) return { rows: [{ present: true }] };
    if (sql.includes('INSERT INTO reviews')) {
      assert.deepEqual(params.slice(0, 4), [trackId, 'Test', 4, 'Test']);
      return { rows: [review] };
    }
    assert.deepEqual(params, [trackId]);
    return { rows: [stats] };
  });
  const response = await fetch(base + '/reviews', reviewPost({}));
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { review, track: stats, status: 'approved' });
});

test('locked reviews return 403', async () => {
  query.mock.mockImplementation(async (sql) => {
    if (sql.includes('INSERT INTO reviews')) throw Object.assign(new Error('Locked'), { code: 'P0001' });
    return { rows: [{ present: true }] };
  });
  await checkError('/reviews', 403, reviewPost({}, '192.0.2.4'));
});

test('the sixth review from one IP is rate limited', async () => {
  const post = reviewPost({ rating: 0 }, '192.0.2.3');
  for (let i = 0; i < 5; i++) await checkError('/reviews', 400, post);
  await checkError('/reviews', 429, post);
});

function upload(body) {
  return { method: 'POST', headers: { 'Content-Type': 'image/png' }, body };
}

test('fake PNGs are rejected before storage', async () => {
  await checkError('/uploads', 415, upload('plain text'));
  assert.equal(writeFile.mock.callCount(), 0);
});

test('a one-pixel PNG is stored unchanged', async () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );
  const response = await fetch(base + '/uploads', upload(png));
  assert.equal(response.status, 200);
  const { url } = await response.json();
  assert.match(url, /^\/uploads\/[\da-f-]{36}\.png$/);
  assert.equal(writeFile.mock.callCount(), 1);
  assert.deepEqual(writeFile.mock.calls[0].arguments[1], png);
});

test('uploads over 5 MiB are rejected before storage', async () => {
  await checkError('/uploads', 413, upload(Buffer.alloc(5 * 1024 ** 2 + 1)));
  assert.equal(writeFile.mock.callCount(), 0);
});
