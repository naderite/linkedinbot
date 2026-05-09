create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema extensions;

create table if not exists public.content_inputs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  source text not null default 'manual',
  raw_input text not null,
  category text,
  tools_used text,
  target_audience text,
  public_ok boolean not null default true,
  used_for_post boolean not null default false,
  used_at timestamptz
);

create table if not exists public.github_activity (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  repo_name text not null,
  commit_sha text unique,
  commit_message text,
  commit_url text,
  author_date timestamptz,
  is_meaningful boolean default null,
  meaning_reason text,
  used_for_post boolean not null default false,
  used_at timestamptz
);

create table if not exists public.fallback_topics (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  pillar text not null,
  topic text not null,
  angle text,
  used_count int not null default 0,
  last_used_at timestamptz,
  active boolean not null default true,
  unique (pillar, topic)
);

create table if not exists public.content_drafts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  source_type text not null check (source_type in ('manual', 'github', 'fallback')),
  source_input_id uuid references public.content_inputs(id) on delete set null,
  github_activity_id uuid references public.github_activity(id) on delete set null,
  fallback_topic_id uuid references public.fallback_topics(id) on delete set null,
  pillar text,
  angle text,
  detected_activity text,
  draft text not null,
  short_version text,
  cta text,
  hashtags text[],
  quality_score int check (quality_score between 1 and 10),
  status text not null default 'draft',
  posted_url text,
  posted_at timestamptz
);

create table if not exists public.delivery_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  draft_id uuid references public.content_drafts(id) on delete set null,
  channel text not null default 'telegram',
  recipient text,
  status text not null,
  error_message text
);

create index if not exists content_inputs_post_queue_idx
  on public.content_inputs (used_for_post, public_ok, created_at desc);

create index if not exists github_activity_post_queue_idx
  on public.github_activity (used_for_post, is_meaningful, created_at desc);

create index if not exists fallback_topics_active_idx
  on public.fallback_topics (active, last_used_at asc nulls first, used_count asc);

create index if not exists content_drafts_status_created_idx
  on public.content_drafts (status, created_at desc);

alter table public.content_inputs enable row level security;
alter table public.github_activity enable row level security;
alter table public.content_drafts enable row level security;
alter table public.fallback_topics enable row level security;
alter table public.delivery_logs enable row level security;
