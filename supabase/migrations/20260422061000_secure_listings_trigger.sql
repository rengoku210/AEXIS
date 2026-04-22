-- Security Migration: Protect Listing Fields from Seller Spoofing

CREATE OR REPLACE FUNCTION public.protect_listing_fields_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Apply restrictions only if the user is NOT an admin
  -- (Admins retain full edit power)
  IF NOT public.has_role(auth.uid(), 'admin') THEN
  
    -- Prevent modification of protected system/admin fields
    -- Force them back to the OLD value if the seller tried to change them
    IF NEW.is_featured IS DISTINCT FROM OLD.is_featured THEN
      NEW.is_featured = OLD.is_featured;
    END IF;
    
    IF NEW.is_spotlighted IS DISTINCT FROM OLD.is_spotlighted THEN
      NEW.is_spotlighted = OLD.is_spotlighted;
    END IF;
    
    IF NEW.view_count IS DISTINCT FROM OLD.view_count THEN
      NEW.view_count = OLD.view_count;
    END IF;
    
    IF NEW.order_count IS DISTINCT FROM OLD.order_count THEN
      NEW.order_count = OLD.order_count;
    END IF;
    
    IF NEW.rating_avg IS DISTINCT FROM OLD.rating_avg THEN
      NEW.rating_avg = OLD.rating_avg;
    END IF;
    
    IF NEW.rating_count IS DISTINCT FROM OLD.rating_count THEN
      NEW.rating_count = OLD.rating_count;
    END IF;
    
    IF NEW.featured_until IS DISTINCT FROM OLD.featured_until THEN
      NEW.featured_until = OLD.featured_until;
    END IF;
    
    IF NEW.spotlight_until IS DISTINCT FROM OLD.spotlight_until THEN
      NEW.spotlight_until = OLD.spotlight_until;
    END IF;
    
    IF NEW.approved_at IS DISTINCT FROM OLD.approved_at THEN
      NEW.approved_at = OLD.approved_at;
    END IF;
    
    IF NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason THEN
      NEW.rejection_reason = OLD.rejection_reason;
    END IF;
    
    -- Restrict status transitions
    -- Sellers can only flip between 'draft' and 'pending'.
    -- If the current status is active/sold, the RLS policy already blocks the update.
    -- But if they are editing a pending/draft listing, they CANNOT set it to active.
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NEW.status NOT IN ('draft', 'pending') THEN
         RAISE EXCEPTION 'Sellers are not permitted to change listing status to %', NEW.status;
      END IF;
    END IF;
    
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_listing_fields_update ON public.listings;
CREATE TRIGGER trg_protect_listing_fields_update
  BEFORE UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.protect_listing_fields_update();


-- Same protection for INSERT
CREATE OR REPLACE FUNCTION public.protect_listing_fields_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    NEW.is_featured = false;
    NEW.is_spotlighted = false;
    NEW.view_count = 0;
    NEW.order_count = 0;
    NEW.rating_avg = 0;
    NEW.rating_count = 0;
    NEW.featured_until = NULL;
    NEW.spotlight_until = NULL;
    NEW.approved_at = NULL;
    NEW.rejection_reason = NULL;

    -- Sellers can only create draft or pending listings
    IF NEW.status NOT IN ('draft', 'pending') THEN
      NEW.status = 'draft';
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_listing_fields_insert ON public.listings;
CREATE TRIGGER trg_protect_listing_fields_insert
  BEFORE INSERT ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.protect_listing_fields_insert();
