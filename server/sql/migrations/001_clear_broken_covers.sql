BEGIN;

SELECT id, cover_image_url
FROM tracks
WHERE cover_image_url ~* '^((https?:)?//[^/?#]+)?/uploads/'
FOR UPDATE;

UPDATE tracks
SET cover_image_url = NULL
WHERE cover_image_url ~* '^((https?:)?//[^/?#]+)?/uploads/';

COMMIT;
