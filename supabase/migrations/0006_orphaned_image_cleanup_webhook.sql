-- ============================================================================
-- Migration: Webhook to delete orphaned images from Supabase Storage
-- Triggers AFTER UPDATE on product_images to clean up removed image files
-- via the delete-orphaned-images Edge Function.
--
-- NOTE: This uses pg_net (built-in to Supabase) to make async HTTP calls.
-- The Edge Function URL is project-specific -- do NOT change without redeploying.
-- ============================================================================

create extension if not exists pg_net;

-- Function that fires the webhook via pg_net
create or replace function notify_delete_orphaned_images()
returns trigger as $$
declare
  payload jsonb;
begin
  payload = jsonb_build_object(
    'type',       'UPDATE',
    'table',      TG_TABLE_NAME,
    'record',     row_to_json(NEW),
    'old_record', row_to_json(OLD)
  );

  perform net.http_post(
    url     := 'https://megnuywgdxbdqkahyxse.supabase.co/functions/v1/delete-orphaned-images',
    headers := jsonb_build_object(
      'Content-Type',  'application/json',
      'Authorization', 'Bearer ' || current_setting('app.service_role_key', true)
    ),
    body    := payload::text
  );

  return NEW;
end;
$$ language plpgsql security definer;

-- Attach the trigger to product_images (row-level, after update)
drop trigger if exists trg_delete_orphaned_images on product_images;

create trigger trg_delete_orphaned_images
  after update on product_images
  for each row
  when (OLD.image_url is distinct from NEW.image_url)
  execute function notify_delete_orphaned_images();
