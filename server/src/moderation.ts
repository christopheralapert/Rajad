import { query } from './db.js';

async function detectModeration() {
  const [row] = await query<{ present: boolean }>(`
    SELECT EXISTS (
      SELECT 1 FROM pg_attribute
      WHERE attrelid = 'public.reviews'::regclass AND attname = 'status' AND NOT attisdropped
    ) AS present
  `);
  const enabled = process.env.REVIEW_MODERATION === 'true';
  if (enabled && !row.present) console.warn('Review moderation requires migration 003');
  return {
    hasStatus: row.present,
    status: enabled && row.present ? 'pending' : 'approved',
    publicReviews: row.present ? "(SELECT * FROM reviews WHERE status = 'approved')" : 'reviews',
  };
}

let detection: ReturnType<typeof detectModeration> | undefined;

export function moderation() {
  // Share the startup probe. A database outage must never expose unapproved rows.
  return detection ??= detectModeration().catch((error) => {
    detection = undefined;
    throw error;
  });
}
