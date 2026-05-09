# LinkedIn Personal Brand Assistant

Supabase-only MVP for generating LinkedIn draft reminders from manual inputs, selected GitHub activity, or fallback topics.
Draft generation uses the Gemini Developer API through AI Studio, with `gemini-2.5-flash-lite` as the default model to keep usage within the free-tier-friendly Flash family.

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
GEMINI_API_KEY
```

`SUPABASE_SERVICE_ROLE_KEY` is the preferred variable name. Local setups that still use `SUPABASE_KEY` are accepted as a backward-compatible alias.

`TELEGRAM_*` and `GITHUB_*` are optional at runtime. Missing values are logged or skipped without crashing the scheduled workflow.

`GEMINI_MODEL` is optional and defaults to `gemini-2.5-flash-lite`.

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
