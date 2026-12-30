# Database changes

Apply migrations manually in numeric order. Before applying `002_rls.sql`, run its
header query using the API connection role. Check the result for every table.
The role also needs its usual SQL privileges. Review and remove any existing
client policies on these tables before applying the migration. The migration
leaves the extension's spatial reference table alone.

## Review moderation

Apply `003_review_moderation.sql` before setting `REVIEW_MODERATION=true`.
Restart the API after changing the schema or the setting. The API checks for
the column at startup. Without it, all reviews are treated as approved.

Existing reviews start as `approved`. With moderation enabled, new reviews start
as `pending`. In Supabase Table Editor, open `public.reviews`, filter `status`
to `pending`, check the text and photos, then edit the status cell and save.
Use `approved` to publish or `hidden` to withhold a review. Only approved reviews
appear in public results, ratings, counts and fallback images. Files in a
public Storage bucket remain accessible to anyone with their URL.

The default `REVIEW_MODERATION=false` approves new reviews immediately.
Previously pending or hidden reviews keep their status.

## Database connections

Set `DB_SSL=verify` to verify the server certificate. Supply a PEM certificate
in `DB_SSL_CA` or its path in `DB_SSL_CA_FILE` for a private CA. Explicit
settings take precedence over URL SSL parameters. Localhost defaults to
`disable`. Elsewhere, leaving the setting unset retains the connection's TLS
selection and logs a warning. TLS connections require certificate verification.
