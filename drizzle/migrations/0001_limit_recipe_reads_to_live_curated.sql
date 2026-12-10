ALTER POLICY "Read recipes" ON public.recipes
  USING (source_type = 'curated' AND is_archived = false);