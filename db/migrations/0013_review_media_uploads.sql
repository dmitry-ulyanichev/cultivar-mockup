-- Staged media uploads bridge the gap between choosing a file in the review
-- composer and submitting the review. A staged row is promoted to
-- opinion_media (keeping the same id, so its /api/media/<id> URL never changes)
-- when the review is submitted.

create table review_media_uploads (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  type media_type not null,
  storage_key text not null unique,
  mime_type text not null,
  byte_size integer not null check (byte_size > 0),
  original_name text,
  created_at timestamptz not null default now()
);

create index review_media_uploads_profile_idx
  on review_media_uploads (profile_id, created_at desc);

alter table opinion_media
  add column storage_key text,
  add column mime_type text;

create unique index opinion_media_storage_key_uq
  on opinion_media (storage_key)
  where storage_key is not null;
