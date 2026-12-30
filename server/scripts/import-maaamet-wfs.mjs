import 'dotenv/config';
import pg from 'pg';
import crypto from 'node:crypto';

import { VERIFIED_TRAIL_LAYERS } from '../src/verified-trail-layers.mjs';

const { Client } = pg;

const WFS_ENDPOINT = process.env.MAAAMET_POI_WFS || 'https://teenus.maaamet.ee/ows/huviobjektid-poi';

const VERIFIED_TYPENAMES = VERIFIED_TRAIL_LAYERS.map((x) => x.typeName);

const TYPE_NAMES = (process.env.MAAAMET_POI_TYPENAMES || VERIFIED_TYPENAMES.join(','))
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const ALLOW_UNVERIFIED = String(process.env.ALLOW_UNVERIFIED_LAYERS || '').toLowerCase() === 'true' ||
  String(process.env.ALLOW_UNVERIFIED_LAYERS || '') === '1';

const unverified = TYPE_NAMES.filter((t) => !VERIFIED_TYPENAMES.includes(t));
if (unverified.length && !ALLOW_UNVERIFIED) {
  console.error(
    `Refusing to import unverified layer(s): ${unverified.join(', ')}\n` +
      `Add them to server/src/verified-trail-layers.mjs or set ALLOW_UNVERIFIED_LAYERS=true to override.`,
  );
  process.exit(1);
}

const OUTPUT_FORMAT = 'application/json; subtype=geojson';
const PAGE_SIZE = Number(process.env.WFS_PAGE_SIZE || 5000);

// Maa-amet POI WFS layers may return geometry in EPSG:3301 (L-EST97, metres)
// even when requesting EPSG:4326. Detect by coordinate magnitude.
function detectInputSrid(geometry) {
  try {
    if (!geometry) return 4326;
    const { type, coordinates } = geometry;
    const first =
      type === 'LineString'
        ? coordinates?.[0]
        : type === 'MultiLineString'
          ? coordinates?.[0]?.[0]
          : null;
    if (!Array.isArray(first) || first.length < 2) return 4326;
    const [x, y] = first;
    // If outside lon/lat bounds, assume projected coords (EPSG:3301)
    if (Math.abs(x) > 180 || Math.abs(y) > 90) return 3301;
    return 4326;
  } catch {
    return 4326;
  }
}

// Some WFS/GeoJSON responses may come with axis order swapped (lat,lon instead of lon,lat)
// when using EPSG:4326. Detect Estonia-like ranges and swap coordinates.
function normalizeAxisOrder4326(geometry) {
  if (!geometry) return geometry;
  const swapNeeded = (coord) => {
    if (!Array.isArray(coord) || coord.length < 2) return false;
    const [x, y] = coord;
    // Estonia roughly: lon ~ 21..29, lat ~ 57..60
    // Swapped would look like: x ~ 57..60, y ~ 21..29
    return x >= 50 && x <= 70 && y >= 10 && y <= 40;
  };

  const swap = (coord) => [coord[1], coord[0], ...coord.slice(2)];

  const walk = (obj) => {
    if (!obj) return obj;
    if (obj.type === 'LineString') {
      if (swapNeeded(obj.coordinates?.[0])) {
        return { ...obj, coordinates: obj.coordinates.map(swap) };
      }
      return obj;
    }
    if (obj.type === 'MultiLineString') {
      const first = obj.coordinates?.[0]?.[0];
      if (swapNeeded(first)) {
        return { ...obj, coordinates: obj.coordinates.map((line) => line.map(swap)) };
      }
      return obj;
    }
    if (obj.type === 'GeometryCollection') {
      return { ...obj, geometries: (obj.geometries || []).map(walk) };
    }
    return obj;
  };

  return walk(geometry);
}

function pick(props, keys) {
  for (const k of keys) {
    if (props && props[k] != null && String(props[k]).trim() !== '') return props[k];
  }
  return null;
}

function stableId(typename, feature) {
  const p = feature?.properties || {};
  const raw =
    pick(p, ['tunnus', 'TUNNUS', 'objectid', 'OBJECTID', 'id', 'ID', 'fid', 'FID']) ??
    feature?.id;
  if (raw != null) return `${typename}:${raw}`;
  // fallback: hash geometry + name
  const h = crypto
    .createHash('sha1')
    .update(JSON.stringify(feature?.geometry || {}))
    .update(String(pick(p, ['nimi', 'NIMI', 'name', 'NAME']) || ''))
    .digest('hex');
  return `${typename}:${h}`;
}

function prepare(layer, feature) {
  const props = feature?.properties;
  const geometry = feature?.geometry;
  const lines = geometry?.type === 'MultiLineString' ? geometry.coordinates
    : geometry?.type === 'LineString' ? [geometry.coordinates] : [];
  if (!props || typeof props !== 'object' || Array.isArray(props) ||
      !Array.isArray(lines) || !lines.length || !lines.every(line =>
        Array.isArray(line) && line.length >= 2 && line.every(point =>
          Array.isArray(point) && point.length >= 2 && point.every(Number.isFinite)))) {
    throw new Error('Invalid feature');
  }

  const source_id = stableId(layer, feature);
  const name_et = String(pick(props, ['nimi', 'NIMI', 'name', 'NAME']) ?? source_id);
  const places = [
    pick(props, ['ov', 'OV']), pick(props, ['mk', 'MK']),
    pick(props, ['maakond', 'MAAKOND']), pick(props, ['omavalitsus', 'OMAVALITSUS']),
  ].filter(Boolean).map(value => value.trim());
  const county_et = places.find(value => value.endsWith(' maakond'));
  const municipality_et = places.find(value => !value.endsWith(' maakond'));
  const county_en = county_et?.replace(/ maakond$/, ' County');
  const municipality_en = municipality_et?.replace(/ vald$/, ' Parish').replace(/ linn$/, '');
  const srid = detectInputSrid(geometry);
  return {
    source_id, name_et,
    name_en: String(pick(props, ['name_en', 'NAME_EN', 'nimi_en', 'NIMI_EN']) ?? name_et),
    county_et, county_en, municipality_et, municipality_en,
    location_et: [municipality_et, county_et].filter(Boolean).join(', ') || null,
    location_en: [municipality_en, county_en].filter(Boolean).join(', ') || null,
    description_et: pick(props, ['kirjeldus', 'KIRJELDUS', 'info', 'INFO']),
    raw_props: { ...props, typename: layer, url: pick(props, ['url', 'URL']) },
    geometry: srid === 4326 ? normalizeAxisOrder4326(geometry) : geometry, srid,
  };
}

async function download(layer) {
  const rows = new Map();
  let expected;
  for (;;) {
    const url = new URL(WFS_ENDPOINT);
    const params = {
      service: 'WFS', version: '2.0.0', request: 'GetFeature', typeNames: layer,
      srsName: process.env.MAAAMET_SRS || 'EPSG:3301', outputFormat: OUTPUT_FORMAT,
      count: String(PAGE_SIZE), startIndex: String(rows.size),
    };
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    const response = await fetch(url, {
      headers: { 'User-Agent': 'rajad-webapp/1.0' }, signal: AbortSignal.timeout(120000),
    });
    if (!response.ok) throw new Error('WFS request failed');
    const data = await response.json();
    if (!Array.isArray(data.features)) throw new Error('Missing features');
    const count = data.numberMatched ?? data.totalFeatures;
    if (count != null && count !== 'unknown') {
      if (!Number.isSafeInteger(+count) || (expected != null && expected !== +count)) {
        throw new Error('Invalid WFS count');
      }
      expected = +count;
    }
    for (const feature of data.features) {
      const row = prepare(layer, feature);
      if (rows.has(row.source_id)) throw new Error('Duplicate source ID');
      rows.set(row.source_id, row);
    }
    if (!data.features.length || rows.size === expected ||
        (expected == null && data.features.length < PAGE_SIZE)) break;
    if (rows.size > expected) throw new Error('Excess features');
  }
  if (!rows.size || (expected != null && rows.size !== expected)) throw new Error('Incomplete layer');
  return [...rows.values()];
}

const source = 'maaamet_poi_wfs';
const layerSql = `CASE WHEN strpos(source_id, ':') > 0 THEN split_part(source_id, ':', 1)
  ELSE raw_props->>'typename' END`;
const scope = `source = $1 AND ${layerSql} = ANY($2::text[])`;
const fields = `source_id, name_et, name_en, county_et, county_en, municipality_et, municipality_en,
  location_et, location_en, description_et, raw_props, geom, length_km, start_point`;
function qualifiedFields(alias) {
  return fields.split(',').map(field => alias + '.' + field.trim()).join(', ');
}
const incomingFields = qualifiedFields('i');

async function stage(client, rows) {
  for (let offset = 0; offset < rows.length; offset += 250) {
    await client.query(`
      WITH parsed AS MATERIALIZED (
        SELECT f.*, ST_Transform(ST_CollectionExtract(ST_MakeValid(
          ST_SetSRID(ST_Force2D(ST_GeomFromGeoJSON(geometry::text)), srid)), 2), 4326) AS g
        FROM jsonb_to_recordset($1) AS f(
          source_id text, name_et text, name_en text, county_et text, county_en text,
          municipality_et text, municipality_en text, location_et text, location_en text,
          description_et text, raw_props jsonb, geometry jsonb, srid int)
      )
      INSERT INTO incoming (${fields})
      SELECT source_id, name_et, name_en, county_et, county_en, municipality_et, municipality_en,
        location_et, location_en, description_et, raw_props, g,
        round((ST_Length(g::geography) / 1000)::numeric, 2),
        ST_StartPoint(ST_GeometryN(ST_LineMerge(g), 1))
      FROM parsed
    `, [JSON.stringify(rows.slice(offset, offset + 250))]);
  }
}

async function reconcile(client, layers) {
  // Prevent a concurrent review insertion racing the ON DELETE CASCADE check.
  await client.query('LOCK TABLE tracks, reviews IN SHARE ROW EXCLUSIVE MODE');
  const { rows } = await client.query(`
    SELECT ${layerSql} AS layer, count(*)::int AS total FROM tracks WHERE ${scope} GROUP BY 1
  `, [source, TYPE_NAMES]);
  for (const { layer, total } of rows) {
    if (layers.get(layer).length * 5 < total * 4) {
      console.error(`${layer}: alla 80% (${layers.get(layer).length}/${total})`);
      throw new Error('Too few rows');
    }
  }

  await client.query(`
    CREATE TEMP TABLE incoming ON COMMIT DROP AS SELECT id, ${fields} FROM tracks WITH NO DATA;
    ALTER TABLE incoming ADD PRIMARY KEY (source_id), ALTER geom SET NOT NULL,
      ALTER start_point SET NOT NULL, ADD CHECK (NOT ST_IsEmpty(geom));
  `);
  for (const features of layers.values()) await stage(client, features);

  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '_');
  const backup = 'maintenance.tracks_before_import_' + stamp;
  await client.query('CREATE SCHEMA IF NOT EXISTS maintenance');
  await client.query(`CREATE TABLE ${backup} AS SELECT * FROM tracks WHERE ${scope}`, [source, TYPE_NAMES]);
  await client.query(`
    CREATE TABLE IF NOT EXISTS maintenance.removed_stale_tracks AS SELECT * FROM tracks WITH NO DATA;
    ALTER TABLE maintenance.removed_stale_tracks ENABLE ROW LEVEL SECURITY;
    ALTER TABLE ${backup} ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON maintenance.removed_stale_tracks, ${backup} FROM PUBLIC;

    UPDATE incoming i SET id = b.id FROM ${backup} b WHERE i.source_id = b.source_id;
    WITH old_rows AS (
      SELECT id, ${layerSql} AS layer, NULLIF(trim(raw_props->>'poi_id'), '') AS poi FROM ${backup}
    ), new_rows AS (
      SELECT source_id, raw_props->>'typename' AS layer, NULLIF(trim(raw_props->>'poi_id'), '') AS poi FROM incoming
    ), pairs AS (
      SELECT layer, poi, min(id::text)::uuid AS id, min(source_id) AS source_id
      FROM old_rows JOIN new_rows USING (layer, poi) GROUP BY layer, poi HAVING count(*) = 1
    )
    UPDATE incoming i SET id = p.id FROM pairs p
    WHERE i.source_id = p.source_id AND i.id IS NULL
      AND NOT EXISTS (SELECT FROM incoming exact WHERE exact.id = p.id);
    CREATE UNIQUE INDEX ON incoming (id);
  `);

  const result = await client.query(`
    WITH updated AS (
      UPDATE tracks t SET (${fields}) = (${incomingFields})
      FROM incoming i WHERE i.id = t.id AND ( ${incomingFields} ) IS DISTINCT FROM
        (${qualifiedFields('t')})
      RETURNING t.raw_props->>'typename' AS layer
    ), inserted AS (
      INSERT INTO tracks (source, ${fields})
      SELECT $1, ${fields} FROM incoming WHERE id IS NULL RETURNING raw_props->>'typename' AS layer
    ), stale AS (
      SELECT b.id, ${layerSql} AS layer, EXISTS (SELECT FROM reviews r WHERE r.track_id = b.id) AS reviewed
      FROM ${backup} b WHERE NOT EXISTS (SELECT FROM incoming i WHERE i.id = b.id)
    ), removed AS (
      DELETE FROM tracks t USING stale s WHERE t.id = s.id AND NOT s.reviewed RETURNING t.*
    ), archived AS (
      INSERT INTO maintenance.removed_stale_tracks SELECT * FROM removed RETURNING ${layerSql} AS layer
    )
    SELECT layer, count(*)::int AS total,
      (SELECT count(*) FROM inserted WHERE inserted.layer = l.layer)::int AS inserted,
      (SELECT count(*) FROM updated WHERE updated.layer = l.layer)::int AS updated,
      (SELECT count(*) FROM archived WHERE archived.layer = l.layer)::int AS moved,
      (SELECT count(*) FROM stale WHERE stale.layer = l.layer AND reviewed)::int AS kept
    FROM (SELECT raw_props->>'typename' AS layer FROM incoming) l GROUP BY layer ORDER BY layer
  `, [source]);
  for (const { layer, total, inserted, updated, moved, kept } of result.rows) {
    console.log(`${layer}: inserted=${inserted} updated=${updated} unchanged=${total - inserted - updated} moved to backup=${moved} kept because of reviews=${kept}`);
  }
}

const args = process.argv.slice(2);
const apply = args.length === 1 && args[0] === '--apply';
let phase = 'seadistus';
let client;
let inTransaction = false;
try {
  if ((args.length && !apply) || !TYPE_NAMES.length || !Number.isSafeInteger(PAGE_SIZE) || PAGE_SIZE < 1) {
    throw new Error('Invalid options');
  }
  const { databaseConfig, local } = await import('../src/databaseConfig.mjs');
  console.log(`${local ? 'local' : 'remote'} — ${apply ? 'apply' : 'dry run'}`);
  const layers = new Map();
  for (const layer of new Set(TYPE_NAMES)) {
    phase = 'WFS ' + layer;
    layers.set(layer, await download(layer));
  }
  phase = 'andmebaasiühendus';
  client = new Client({ ...databaseConfig, connectionTimeoutMillis: 90000 });
  client.on('error', () => { process.exitCode = 1; });
  await client.connect();
  phase = 'tehing';
  await client.query('BEGIN');
  inTransaction = true;
  await client.query('SET LOCAL row_security = off');
  await reconcile(client, layers);
  await client.query(apply ? 'COMMIT' : 'ROLLBACK');
  console.log(apply ? 'Import salvestatud.' : 'Prooviimport lõpetatud, muudatused tagasi pööratud.');
} catch {
  if (inTransaction) await client.query('ROLLBACK').catch(() => {});
  console.error(`Import ebaõnnestus (${phase}).`);
  process.exitCode = 1;
} finally {
  if (client) await client.end().catch(() => { process.exitCode = 1; });
}
