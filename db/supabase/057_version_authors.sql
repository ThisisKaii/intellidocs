-- Who edited a shared document, per version: the person who saved the version and everyone who
-- edited it since the version before. Private documents leave both empty.
alter table public.document_versions add column if not exists edited_by uuid references auth.users(id) on delete set null;
alter table public.document_versions add column if not exists contributors uuid[];
