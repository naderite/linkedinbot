# LinkedIn Personal Brand Assistant

Supabase-only MVP for generating LinkedIn draft reminders from manual inputs, selected GitHub activity, or fallback topics.

The real LLM layer is intentionally not implemented. The Edge Functions use a deterministic stub provider with the same output shape expected from a future LLM provider.

## Project Shape

- Supabase Postgres schema and seed data in `supabase/migrations` and `supabase/seed.sql`
- Edge Functions in `supabase/functions`
- Shared runtime helpers in `supabase/functions/_shared`
- Local core tests in `test`
- Manual scheduling SQL in `supabase/sql/schedule_linkedin_runner.sql`

## Required Runtime Secrets

Set these in Supabase before running the live workflow:

```text
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
FUNCTION_SHARED_SECRET
TELEGRAM_BOT_TOKEN
TELEGRAM_CHAT_ID
GITHUB_TOKEN
GITHUB_REPOS
```

`TELEGRAM_*` and `GITHUB_*` are optional at runtime. Missing values are logged or skipped without crashing the scheduled workflow.

## Local Checks

```bash
npm test
npm run check
```

## Deploy

```bash
supabase db push
supabase functions deploy create-input --no-verify-jwt
supabase functions deploy sync-github --no-verify-jwt
supabase functions deploy generate-post --no-verify-jwt
supabase functions deploy send-reminder --no-verify-jwt
supabase functions deploy scheduled-runner --no-verify-jwt
```

After setting `FUNCTION_SHARED_SECRET`, run `supabase/sql/schedule_linkedin_runner.sql` with the project URL and secret to activate cron.

