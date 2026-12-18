-- Prepare the target for the real-world source catalog.
--
-- The mockup catalog is being replaced by the GrowDiaries source import:
--   * strains are addressed by (breeder slug, strain slug), not a global slug
--   * legacy_id (mockup id) and genetics_type are removed
--   * imported opinions are origin = 'legacy' and carry their source author/ref
--   * breeders get a generated unique code when none is supplied

alter table strains drop column legacy_id;
alter table strains drop column genetics_type;

alter table strains drop constraint strains_slug_key;
alter table strains
  add constraint strains_breeder_slug_key unique (breeder_id, slug);

-- Ratings are normalized to 1-5 from the source's 0-10 scale. A source rating
-- of 1/10 becomes 0.5/5, so allow half a star at the bottom end.
alter table strain_opinions drop constraint if exists strain_opinions_rating_check;
alter table strain_opinions
  add constraint strain_opinions_rating_check
  check (rating is null or rating between 0.5 and 5);

alter table strains drop constraint if exists strains_rating_range;
alter table strains
  add constraint strains_rating_range
  check (rating is null or rating between 0.5 and 5);

-- Imported source rows keep the grower name so they can render alongside user
-- reviews without creating fake profiles/accounts.
alter table strain_opinions add column source_author text;

-- One source record (diary URL) maps to at most one opinion per target strain.
-- Partial so user rows (source_ref null) are unaffected.
create unique index strain_opinions_source_ref_uq
  on strain_opinions (strain_id, source_ref)
  where source_ref is not null;

-- Derive a unique 2-6 uppercase breeder code from the breeder name. Examples:
--   Fast Buds -> FB, Royal Queen Seeds -> RQS, Zamnesia -> ZAM
-- Collisions get a numeric suffix within the 6 character budget.
create or replace function generate_breeder_code(p_name text)
returns text
language plpgsql
as $$
declare
  base text;
  candidate text;
  n integer := 1;
  cleaned text;
  words text[];
begin
  cleaned := regexp_replace(coalesce(p_name, ''), '''s\y', '', 'gi');
  words := array(
    select w
      from regexp_split_to_table(cleaned, '[^A-Za-z0-9]+') as w
     where length(w) > 0
  );

  if array_length(words, 1) > 1 then
    base := upper(array_to_string(array(
      select left(w, 1) from unnest(words) as w
    ), ''));
  elsif array_length(words, 1) = 1 then
    base := upper(left(words[1], 3));
  else
    base := 'BR';
  end if;

  if length(base) < 2 then
    base := rpad(base, 2, 'X');
  end if;
  base := left(base, 6);

  candidate := base;
  while exists (select 1 from breeders b where b.code = candidate) loop
    n := n + 1;
    candidate := left(base, greatest(1, 6 - length(n::text))) || n::text;
  end loop;

  return candidate;
end;
$$;

create or replace function set_breeder_code()
returns trigger
language plpgsql
as $$
begin
  if new.code is null or btrim(new.code) = '' then
    new.code := generate_breeder_code(new.name);
  else
    new.code := upper(btrim(new.code));
  end if;
  return new;
end;
$$;

create trigger breeders_generate_code
  before insert on breeders
  for each row execute function set_breeder_code();
