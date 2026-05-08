-- Run this manually after setting FUNCTION_SHARED_SECRET in a private SQL session.
-- Replace the URL and secret placeholders before execution.

select cron.unschedule(jobname)
from cron.job
where jobname in (
  'linkedin-post-reminder-monday',
  'linkedin-post-reminder-wednesday',
  'linkedin-post-reminder-friday'
);

select cron.schedule(
  'linkedin-post-reminder-monday',
  '0 8 * * 1',
  $$
  select net.http_post(
    url := 'https://cexgldsbryvawakaplhs.supabase.co/functions/v1/scheduled-runner',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-function-secret', 'REPLACE_WITH_FUNCTION_SHARED_SECRET'
    ),
    body := jsonb_build_object('source', 'cron', 'day', 'monday')
  );
  $$
);

select cron.schedule(
  'linkedin-post-reminder-wednesday',
  '0 8 * * 3',
  $$
  select net.http_post(
    url := 'https://cexgldsbryvawakaplhs.supabase.co/functions/v1/scheduled-runner',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-function-secret', 'REPLACE_WITH_FUNCTION_SHARED_SECRET'
    ),
    body := jsonb_build_object('source', 'cron', 'day', 'wednesday')
  );
  $$
);

select cron.schedule(
  'linkedin-post-reminder-friday',
  '0 8 * * 5',
  $$
  select net.http_post(
    url := 'https://cexgldsbryvawakaplhs.supabase.co/functions/v1/scheduled-runner',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-function-secret', 'REPLACE_WITH_FUNCTION_SHARED_SECRET'
    ),
    body := jsonb_build_object('source', 'cron', 'day', 'friday')
  );
  $$
);
