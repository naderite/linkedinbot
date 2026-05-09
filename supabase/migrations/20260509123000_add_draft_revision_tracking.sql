alter table public.content_drafts
  add column if not exists chat_id text,
  add column if not exists parent_draft_id uuid references public.content_drafts(id) on delete set null,
  add column if not exists revision_note text;

create index if not exists content_drafts_chat_created_idx
  on public.content_drafts (chat_id, created_at desc);

create index if not exists content_drafts_parent_idx
  on public.content_drafts (parent_draft_id);
