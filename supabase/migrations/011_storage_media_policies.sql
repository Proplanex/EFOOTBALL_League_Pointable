-- 011_storage_media_policies.sql
-- Enables direct uploads into the public `pitchpulse-media` bucket so player photos,
-- club logos, and Hall of Fame images are served via Supabase CDN (1-year cache)
-- instead of being stored as large base64 strings inside PostgreSQL rows.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'pitchpulse-media',
  'pitchpulse-media',
  true,
  1048576, -- 1 MB max per image
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE
SET
  public = true,
  file_size_limit = 1048576,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

-- Public buckets serve files via getPublicUrl() CDN URLs without a SELECT policy.
-- Removing SELECT prevents anonymous clients from listing all files in the bucket.
DROP POLICY IF EXISTS "pitchpulse_media_public_read" ON storage.objects;

DROP POLICY IF EXISTS "pitchpulse_media_public_insert" ON storage.objects;
CREATE POLICY "pitchpulse_media_public_insert" ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'pitchpulse-media'
    AND (storage.foldername(name))[1] IN ('players', 'clubs', 'hof')
  );
