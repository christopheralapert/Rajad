import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { locationSql, tracksSql } from '../src/trackQueries.ts';

test('location expressions classify values in priority order, including county-only trails', () => {
  const db = new DatabaseSync(':memory:');
  const query = db.prepare(`
    SELECT ${locationSql('county')} AS county, ${locationSql('municipality')} AS municipality
    FROM (SELECT ? AS county_et, ? AS municipality_et, ? AS raw_props)
  `);
  const county = 'Harju maakond';
  const town = 'Kiili vald';
  for (const [first, second, props, expected] of [
    [county, town, {}, town],
    [town, county, {}, town],
    ['', null, { ov: town, mk: county }, town],
    [null, '', { ov: county, mk: town }, town],
    [null, 'later', { ov: town, mk: county }, town],
    [county, '', {}, null],
    [null, county, {}, null],
    ['', ' ', { mk: county }, null],
    [null, null, { ov: county }, null],
  ]) {
    assert.deepEqual({ ...query.get(first, second, JSON.stringify(props)) }, { county, municipality: expected });
  }
  db.close();
  const sql = tracksSql(false, 'reviews');
  assert.ok(sql.includes(locationSql('county')));
  assert.ok(sql.includes(locationSql('municipality')));
  assert.match(sql, /preview\.svg'\)/);
  assert.match(sql, /preview\.svg\?v=2'\) AS display_image_url/);
});

test('preview has repeatable contours, halo and start marker, including vertical routes', async () => {
  process.env.DOTENV_CONFIG_PATH = 'test/.env.disabled';
  process.env.DATABASE_URL = 'postgres://127.0.0.1/test';
  const { geometryToSvg } = await import('../src/routes/tracks.ts');
  const line = { type: 'LineString', coordinates: [[0, 0], [0, 1]] };
  const svg = geometryToSvg(line, 'a');
  assert.equal(svg, geometryToSvg(line, 'a'));
  assert.notEqual(svg, geometryToSvg(line, 'b'));
  assert.match(svg, /M180.0 165.0L180.0 15.0/);
  assert.match(svg, /stroke="white".*\s+<use .*stroke="#2563eb"/);
  assert.match(svg, /<circle cx="180.0" cy="165.0".*fill="#15803d" stroke="white"/);
  assert.ok(Buffer.byteLength(svg) < 3000);
  const empty = geometryToSvg(null, 'a');
  assert.ok(empty.startsWith(svg.split('<g fill')[0].trimEnd()));
  assert.match(empty, /No geometry<\/text><\/svg><\/svg>$/);
  assert.match(empty, /linearGradient/);
  assert.doesNotMatch(empty, /circle|#f3f4f6|NaN|Infinity|<image/);
});
