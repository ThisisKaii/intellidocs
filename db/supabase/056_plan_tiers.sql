-- Three plans: Free, Basic and Pro (paid plans are a mock checkout and last 30 days).
-- plan_renews_at now holds the date the paid plan ends. Weekly usage is counted in Redis.
alter table public.user_profiles drop constraint if exists user_profiles_plan_check;
alter table public.user_profiles
  add constraint user_profiles_plan_check check (plan in ('free', 'basic', 'pro'));
