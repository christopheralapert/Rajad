-- The API must connect as the table owner or a BYPASSRLS role.
-- Check as the API user before applying. Expect true for every existing table.
-- SELECT current_user, c.relname,
--   (r.rolsuper OR r.rolbypassrls OR (c.relowner = r.oid AND NOT c.relforcerowsecurity)) AS api_access
-- FROM pg_class c JOIN pg_roles r ON r.rolname = current_user
-- WHERE c.relnamespace = 'public'::regnamespace
--   AND c.relname IN ('tracks', 'reviews', 'app_settings');
-- Save existing grants, policies, RLS flags and function settings before applying.
-- spatial_ref_sys belongs to the PostGIS extension and is left unchanged.

BEGIN;

ALTER TABLE public.tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.app_settings ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  target text;
  grantee text;
  fn text;
BEGIN
  FOREACH target IN ARRAY ARRAY['tracks', 'reviews', 'app_settings'] LOOP
    IF to_regclass('public.' || target) IS NULL THEN CONTINUE; END IF;
    -- Avoid silently retaining a permissive policy or deleting a shared policy.
    IF EXISTS (
      SELECT FROM pg_policies
      WHERE schemaname = 'public' AND tablename = target
        AND roles && ARRAY['public', 'anon', 'authenticated']::name[]
    ) THEN
      RAISE EXCEPTION 'Review existing client policies on public.% before enabling RLS', target;
    END IF;
    FOR grantee IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated') LOOP
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', target, grantee);
    END LOOP;
  END LOOP;

  FOREACH fn IN ARRAY ARRAY['set_track_defaults', 'set_updated_at', 'deny_reviews_when_locked'] LOOP
    IF to_regprocedure('public.' || fn || '()') IS NOT NULL THEN
      EXECUTE format('ALTER FUNCTION public.%I() SET search_path = pg_catalog, public, pg_temp', fn);
    END IF;
  END LOOP;
END;
$$;

COMMIT;

-- Rollback (only for objects previously using defaults, where present)
-- ALTER TABLE public.tracks DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.reviews DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE IF EXISTS public.app_settings DISABLE ROW LEVEL SECURITY;
-- ALTER FUNCTION public.set_track_defaults() RESET search_path;
-- ALTER FUNCTION public.set_updated_at() RESET search_path;
-- ALTER FUNCTION public.deny_reviews_when_locked() RESET search_path;
-- Restore the exact previous grants to anon and authenticated from the saved grants.
