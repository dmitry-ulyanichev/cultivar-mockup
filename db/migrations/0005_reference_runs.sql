-- Reference-strain finder runs and their opinion drafts.
--
-- A run that names a reference strain produces two things at once: finder
-- criteria (a search) and a finder draft (opinion answers about that strain).
-- They are kept in separate tables so preference guesses cannot leak into
-- strain averages, per docs/decisions.md §5.

-- Which draft a run created. Nullable: runs without a reference strain have no
-- draft, and clearing the reference must not delete answers the user gave.
alter table finder_sessions
  add column finder_draft_id uuid references finder_drafts(id) on delete set null;

-- Drafts are per (profile, strain) already, so a second run against the same
-- strain reuses the draft. Record when it was last touched by a run.
alter table finder_drafts
  add column last_run_at timestamptz;

create index finder_sessions_reference_idx
  on finder_sessions (reference_strain_id)
  where reference_strain_id is not null;

-- A draft trait is an expressed preference, which is what makes a reference run
-- different from a plain filter: these rows are why the review form can prefill.
-- The existing unique (draft_id, trait_key, sentiment) already prevents
-- duplicates, so no schema change is needed there.
