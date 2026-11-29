-- Devices a user asked to remember after entering the emailed sign-in code. A remembered device
-- skips the code for 30 days. Only the server (service key) reads or writes this table.
create table if not exists public.trusted_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null,
  label text not null default 'Browser',
  created_at timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create unique index if not exists idx_trusted_devices_token on public.trusted_devices (user_id, token_hash);

alter table public.trusted_devices enable row level security;
