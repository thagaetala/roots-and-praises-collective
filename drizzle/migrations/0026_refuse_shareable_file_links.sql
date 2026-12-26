-- The hosted file service does not name its download request consistently, so a list of allowed
-- requests refused downloads too. Creating a link is always named: refuse exactly that.
DROP POLICY "Heritage files are opened only while signed in" ON storage.objects;
CREATE POLICY "Heritage files never get shareable links" ON storage.objects
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    bucket_id <> 'heritage-media'
    OR COALESCE(storage.operation(), '') NOT LIKE '%sign%'
  );