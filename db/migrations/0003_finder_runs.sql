-- Finder runs are anchored to the application session, not to a URL.
--
-- Criteria live in the URL so result sets stay shareable, but the server needs
-- a stable handle on "this run" to diff each Apply against the previous set.
-- The session cookie already provides that continuity, so one finder run maps
-- to one application session. A reset ends the run and the next Apply starts a
-- new one.

alter table finder_sessions
  add column app_session_id uuid references sessions(id) on delete set null;

-- At most one *active* run per application session. Ended runs stay for history.
create unique index finder_sessions_active_run_uq
  on finder_sessions (app_session_id)
  where app_session_id is not null and completed_at is null;

create index finder_sessions_app_session_idx
  on finder_sessions (app_session_id, created_at desc);

-- Events point at the finder run that produced them, mirroring the other typed
-- target columns (strain_id, curated_list_id, ranking_list_id). Nulling on
-- delete keeps the event row intact when behavioral data is pruned.
alter table events
  add column finder_session_id uuid references finder_sessions(id) on delete set null;

create index events_finder_session_idx
  on events (finder_session_id, occurred_at desc);

-- One Apply can emit several events, so `event_id` cannot be the dedupe key on
-- its own. The client sends an `applyId`; (run, apply, type, trait) is unique
-- within an Apply, which makes a retried or double-clicked submit a no-op
-- instead of duplicate behavioral rows. `coalesce` is needed because
-- `finder_started` and `finder_reset` carry no trait, and NULLs never conflict.
create unique index events_finder_apply_uq on events (
  finder_session_id,
  coalesce(trait_key, ''),
  type,
  (payload ->> 'applyId')
)
  where finder_session_id is not null and payload ? 'applyId';
