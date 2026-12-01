BEGIN;

-- The frontend permits JPEG uploads up to 8 MiB; align the bucket limit.
UPDATE storage.buckets
SET file_size_limit = 8388608,
    allowed_mime_types = ARRAY['image/jpeg']::text[]
WHERE id = 'community-media';

-- This event-trigger helper must not be exposed as an RPC to API roles.
REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;