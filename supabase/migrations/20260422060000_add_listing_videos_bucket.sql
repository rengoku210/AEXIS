-- Fix missing listing-videos bucket
INSERT INTO storage.buckets (id, name, public) VALUES
  ('listing-videos', 'listing-videos', true)
ON CONFLICT (id) DO NOTHING;

-- listing-videos policies (path: {seller_id}/{filename})
CREATE POLICY "listing_videos_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'listing-videos');

CREATE POLICY "listing_videos_seller_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'listing-videos'
    AND auth.uid()::text = (storage.foldername(name))[1]
    AND public.has_role(auth.uid(), 'seller')
  );

CREATE POLICY "listing_videos_seller_update" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'listing-videos'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "listing_videos_seller_delete" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'listing-videos'
    AND (auth.uid()::text = (storage.foldername(name))[1] OR public.has_role(auth.uid(), 'admin'))
  );
