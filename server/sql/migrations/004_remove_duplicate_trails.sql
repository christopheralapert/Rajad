-- Removes the 199 poi_matkarada_j rows that repeat a poi_rmk_matkarada_j row.
-- Copies the rows to a private backup table first and moves any reviews and cover.
-- Everything is one transaction. It stops without changes if the data is not as expected.

BEGIN;

LOCK TABLE public.tracks, public.reviews IN SHARE ROW EXCLUSIVE MODE;

CREATE SCHEMA IF NOT EXISTS maintenance;
REVOKE ALL ON SCHEMA maintenance FROM PUBLIC;

CREATE TEMP TABLE duplicate_pairs ON COMMIT DROP AS
WITH candidates AS (
  SELECT id, name_et, length_km, start_point, geom,
    split_part(source_id, ':', 1) AS layer,
    row_number() OVER (
      PARTITION BY split_part(source_id, ':', 1), name_et, length_km, ST_AsBinary(start_point)
      ORDER BY ST_AsBinary(geom), id
    ) AS n
  FROM public.tracks
  WHERE split_part(source_id, ':', 1) IN ('poi_matkarada_j', 'poi_rmk_matkarada_j')
)
SELECT d.id AS duplicate_id, k.id AS kept_id
FROM candidates d
JOIN candidates k ON k.layer = 'poi_rmk_matkarada_j' AND d.layer = 'poi_matkarada_j'
  AND k.name_et = d.name_et
  AND k.length_km IS NOT DISTINCT FROM d.length_km
  AND ST_AsBinary(k.start_point) IS NOT DISTINCT FROM ST_AsBinary(d.start_point)
  AND ST_AsBinary(k.geom) IS NOT DISTINCT FROM ST_AsBinary(d.geom)
  AND k.n = d.n;

CREATE TABLE maintenance.removed_duplicate_tracks AS
SELECT t.*, p.kept_id, now() AS removed_at
FROM public.tracks t JOIN duplicate_pairs p ON p.duplicate_id = t.id;
ALTER TABLE maintenance.removed_duplicate_tracks ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  pairs int;
  layer_rows int;
  tracks_before int;
  reviews_before int;
BEGIN
  SELECT count(*) INTO pairs FROM duplicate_pairs;
  SELECT count(*) INTO layer_rows FROM public.tracks WHERE split_part(source_id, ':', 1) = 'poi_matkarada_j';
  IF pairs <> 199 OR layer_rows <> 199
    OR (SELECT count(DISTINCT duplicate_id) FROM duplicate_pairs) <> 199
    OR (SELECT count(DISTINCT kept_id) FROM duplicate_pairs) <> 199 THEN
    RAISE EXCEPTION 'Expected 199 exact pairs, found % pairs and % layer rows', pairs, layer_rows;
  END IF;

  SELECT count(*) INTO tracks_before FROM public.tracks;
  SELECT count(*) INTO reviews_before FROM public.reviews;

  UPDATE public.reviews r SET track_id = p.kept_id
  FROM duplicate_pairs p WHERE r.track_id = p.duplicate_id;

  UPDATE public.tracks k SET cover_image_url = d.cover_image_url
  FROM duplicate_pairs p JOIN public.tracks d ON d.id = p.duplicate_id
  WHERE k.id = p.kept_id AND k.cover_image_url IS NULL AND d.cover_image_url IS NOT NULL;

  UPDATE public.tracks k SET featured = true
  FROM duplicate_pairs p JOIN public.tracks d ON d.id = p.duplicate_id
  WHERE k.id = p.kept_id AND d.featured AND NOT k.featured;

  DELETE FROM public.tracks t USING duplicate_pairs p WHERE t.id = p.duplicate_id;

  IF (SELECT count(*) FROM public.tracks) <> tracks_before - 199
    OR (SELECT count(*) FROM public.reviews) <> reviews_before THEN
    RAISE EXCEPTION 'Row counts changed unexpectedly';
  END IF;
END;
$$;

COMMIT;

-- Rollback: list the columns of public.tracks explicitly and copy the rows back.
-- INSERT INTO public.tracks (id, source, source_id, ...)
-- SELECT id, source, source_id, ... FROM maintenance.removed_duplicate_tracks;
