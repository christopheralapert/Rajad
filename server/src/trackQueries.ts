// Namespace route names so they cannot collide with standalone track IDs.
const groupKey = `CASE WHEN starts_with(source_id, 'poi_rmk_matkatee_j:')
  THEN 'route:' || name_et ELSE id::text END`;

export const memberIdsSql = `
  SELECT id FROM tracks
  WHERE ${groupKey} = (SELECT ${groupKey} FROM tracks WHERE id = $1)
`;

function geometrySql(memberFilter: string) {
  return `
    CASE WHEN starts_with(t.source_id, 'poi_rmk_matkatee_j:') THEN (
      SELECT ST_CollectionExtract(ST_Collect(geom ORDER BY id::text), 2)
      FROM tracks WHERE ${memberFilter}
    ) ELSE t.geom END
  `;
}

// Scale the tolerance to the trail so that short trails keep their shape.
export const previewSql = `
  SELECT ST_AsGeoJSON(ST_Simplify(geometry,
    GREATEST(ST_XMax(geometry) - ST_XMin(geometry), ST_YMax(geometry) - ST_YMin(geometry)) / 500,
    true))::json AS geometry_geojson
  FROM (
    SELECT ${geometrySql(`id IN (${memberIdsSql})`)} AS geometry
    FROM tracks t WHERE t.id = $1
  ) trail
`;

export function locationSql(kind: 'county' | 'municipality') {
  const values = ['county_et', "raw_props->>'ov'", 'municipality_et', "raw_props->>'mk'"];
  const operator = kind === 'county' ? 'LIKE' : 'NOT LIKE';
  return `COALESCE(${values.map(value =>
    `CASE WHEN NULLIF(trim(${value}), '') ${operator} '% maakond' THEN trim(${value}) END`
  ).join(', ')})`;
}

export function tracksSql(detail: boolean, publicReviews: string) {
  return `
    WITH members AS (
      SELECT id, ${groupKey} AS group_key, length_km, featured, cover_image_url,
        NULLIF(NULLIF(image_url, '/api/tracks/' || id::text || '/preview.svg'),
          '/api/tracks/' || id::text || '/preview.svg?v=2') AS image_url,
        ${locationSql('county')} AS county,
        ${locationSql('municipality')} AS municipality,
        CASE WHEN raw_props->>'url' ~* '^https?://' THEN raw_props->>'url' END AS source_url
      FROM tracks
      ${detail ? `WHERE id IN (${memberIdsSql})` : ''}
    ), localized AS (
      SELECT members.*,
        regexp_replace(county, ' maakond$', ' County') AS county_en,
        regexp_replace(regexp_replace(municipality, ' vald$', ' Parish'), ' linn$', '') AS municipality_en
      FROM members
    ), grouped AS (
      SELECT min(id::text)::uuid AS id, array_agg(id) AS ids,
        count(*)::int AS segment_count, sum(length_km)::float8 AS length_km,
        bool_or(featured) AS featured,
        array_remove(array_agg(DISTINCT county ORDER BY county), NULL) AS counties_et,
        array_remove(array_agg(DISTINCT county_en ORDER BY county_en), NULL) AS counties_en,
        (array_agg(source_url ORDER BY id::text) FILTER (WHERE source_url IS NOT NULL))[1] AS source_url,
        (array_agg(cover_image_url ORDER BY id::text) FILTER (WHERE cover_image_url IS NOT NULL))[1] AS cover_image_url,
        (array_agg(image_url ORDER BY id::text) FILTER (WHERE image_url IS NOT NULL))[1] AS image_url
      FROM localized GROUP BY group_key
    )
    SELECT t.id, t.source, t.source_id, t.name_et, t.name_en,
      m.county AS county_et, m.county_en, m.municipality AS municipality_et, m.municipality_en,
      COALESCE(NULLIF(concat_ws(', ', m.municipality, m.county), ''), t.location_et) AS location_et,
      COALESCE(NULLIF(concat_ws(', ', m.municipality_en, m.county_en), ''), t.location_en) AS location_en,
      g.counties_et, g.counties_en, g.segment_count, g.source_url,
      t.description_et, t.description_en, g.length_km, t.duration,
      t.difficulty, t.steepness, t.environment, g.image_url, g.cover_image_url,
      COALESCE(g.cover_image_url, s.latest_image, g.image_url,
        '/api/tracks/' || t.id::text || '/preview.svg?v=2') AS display_image_url,
      t.elevation_m::float8 AS elevation_m, t.highlights_et, t.highlights_en,
      ST_Y(t.start_point) AS start_lat, ST_X(t.start_point) AS start_lng,
      g.featured, s.avg_rating, s.review_count
      ${detail ? `, ST_AsGeoJSON(ST_SimplifyPreserveTopology(
        ${geometrySql('id = ANY(g.ids)')}, 0.00003), 5)::json AS geometry_geojson` : ''}
    FROM grouped g
    JOIN tracks t ON t.id = g.id
    JOIN localized m ON m.id = g.id
    CROSS JOIN LATERAL (
      SELECT round(avg(rating)::numeric, 2)::float8 AS avg_rating, count(*)::int AS review_count,
        (array_agg(images[1] ORDER BY created_at DESC, id)
          FILTER (WHERE images[1] IS NOT NULL))[1] AS latest_image
      FROM ${publicReviews} r WHERE track_id = ANY(g.ids)
    ) s
    ORDER BY t.name_et, t.id
  `;
}
