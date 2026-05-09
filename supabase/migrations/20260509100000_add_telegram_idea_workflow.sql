create table if not exists public.idea_sessions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  source text not null default 'telegram',
  chat_id text not null,
  seed_text text
);

create table if not exists public.idea_options (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  session_id uuid not null references public.idea_sessions(id) on delete cascade,
  option_number int not null check (option_number > 0),
  title text not null,
  pillar text,
  angle text not null,
  prompt_text text not null,
  used_for_draft boolean not null default false,
  used_at timestamptz,
  unique (session_id, option_number)
);

alter table public.content_drafts
  add column if not exists idea_option_id uuid references public.idea_options(id) on delete set null;

alter table public.content_drafts
  drop constraint if exists content_drafts_source_type_check;

alter table public.content_drafts
  add constraint content_drafts_source_type_check
  check (source_type in ('manual', 'github', 'fallback', 'idea'));

create index if not exists idea_sessions_chat_created_idx
  on public.idea_sessions (chat_id, created_at desc);

create index if not exists idea_options_session_number_idx
  on public.idea_options (session_id, option_number);

alter table public.idea_sessions enable row level security;
alter table public.idea_options enable row level security;
