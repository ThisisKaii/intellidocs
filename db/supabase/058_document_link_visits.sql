-- Documents a user opened through a share link, so they appear under "Shared with me".
-- A visit counts only while the document still has the same link (share_token): turning the link off or
-- making a new one drops it from the list, and gives no lasting access (unlike an invite or a share code).
create table if not exists public.document_link_visits (
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  share_token text not null,
  visited_at timestamptz not null default now(),
  primary key (document_id, user_id)
);

create index if not exists document_link_visits_user_idx on public.document_link_visits (user_id, visited_at desc);

alter table public.document_link_visits enable row level security;

drop policy if exists "Users see their own link visits" on public.document_link_visits;
create policy "Users see their own link visits" on public.document_link_visits for select
  using (auth.uid() = user_id);
