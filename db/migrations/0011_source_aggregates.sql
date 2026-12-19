-- Source harvests no longer live in strain_opinions.
--
-- Imported GrowDiaries harvests now feed a compact per-strain aggregate input
-- table. The catalog columns and strain_traits are derived from this table plus
-- approved user opinions by refresh_strain_aggregates(). Averages/shares are
-- additive, while medians stay exact by keeping the per-strain value arrays.
--
-- These arrays also back the profile/finder ridge charts, so no legacy rows are
-- needed in strain_opinions.

create table strain_source_stats (
  strain_id uuid primary key references strains(id) on delete cascade,
  source_strain_id integer not null unique,
  criteria_version text not null,
  harvest_count integer not null default 0,
  -- Each element is one harvest's value for the metric; null/absent
  -- observations are simply not included.
  rating_values numeric[] not null default '{}',
  sativa_values smallint[] not null default '{}',
  ease_values text[] not null default '{}',
  odor_values text[] not null default '{}',
  duration_values numeric[] not null default '{}',
  -- Height excludes outdoor harvests (mirrors 0010_indoor_height.sql).
  height_values numeric[] not null default '{}',
  -- Indoor g/m2 for the catalog yield summary; indoor g/plant for the Yield per
  -- Plant Indoors chart; all-env g/plant for the ranking yield summary.
  yield_indoor_m2_values numeric[] not null default '{}',
  yield_indoor_plant_values numeric[] not null default '{}',
  yield_plant_values numeric[] not null default '{}',
  -- Trait mention counts: {"flavor:citrus": 5, "effect:sleepy": 3}
  trait_counts jsonb not null default '{}'::jsonb,
  synced_at timestamptz not null default now()
);

-- strain_opinions carries user-generated content only.
delete from strain_opinions where origin = 'legacy';

drop index if exists strain_opinions_source_ref_uq;
alter table strain_opinions drop column if exists source_author;

create or replace function refresh_strain_aggregates(p_strain_id uuid)
returns void
language plpgsql
as $$
declare
  v_seed_type text;
begin
  select seed_type into v_seed_type from strains where id = p_strain_id;
  if not found then
    return;
  end if;

  with source as (
    select *
      from strain_source_stats
     where strain_id = p_strain_id
  ),
  user_active as materialized (
    select *
      from strain_opinions o
     where o.strain_id = p_strain_id
       and o.origin = 'user'
       and o.status = 'approved'
       and o.deleted_at is null
  ),
  rating_vals as (
    select unnest(s.rating_values) as v from source s
    union all
    select o.rating::numeric from user_active o where o.rating is not null
  ),
  sativa_vals as (
    select unnest(s.sativa_values)::numeric as v from source s
    union all
    select o.sativa_perceived_pct::numeric
      from user_active o
     where o.sativa_perceived_pct is not null
  ),
  ease_vals as (
    select unnest(s.ease_values) as v from source s
    union all
    select o.grow_difficulty::text
      from user_active o
     where o.grow_difficulty is not null
  ),
  ease_counts as (
    select count(*) filter (where v = 'easy') as easy,
           count(*) filter (where v = 'medium') as medium,
           count(*) as total
      from ease_vals
  ),
  odor_vals as (
    select case x.v
             when 'low' then 1.0
             when 'medium' then 2.0
             when 'high' then 3.0
           end as v
      from (
        select unnest(s.odor_values) as v from source s
        union all
        select o.odor_level::text from user_active o where o.odor_level is not null
      ) x
  ),
  duration_vals as (
    select unnest(s.duration_values) as v from source s
    union all
    select case v_seed_type
             when 'Autoflower' then o.cycle_days::numeric / 7.0
             when 'Photoperiod' then o.flower_days::numeric / 7.0
           end
      from user_active o
     where (v_seed_type = 'Autoflower' and o.cycle_days is not null)
        or (v_seed_type = 'Photoperiod' and o.flower_days is not null)
  ),
  height_vals as (
    select unnest(s.height_values) as v from source s
    union all
    select o.mature_height_cm::numeric
      from user_active o
     where o.mature_height_cm is not null
       and o.environment is distinct from 'outdoor'
  ),
  indoor_m2_vals as (
    select unnest(s.yield_indoor_m2_values) as v from source s
    union all
    select o.yield_g_per_m2::numeric
      from user_active o
     where o.environment = 'indoor' and o.yield_g_per_m2 is not null
  ),
  plant_yield_vals as (
    select unnest(s.yield_plant_values) as v from source s
    union all
    select o.yield_g_per_plant::numeric
      from user_active o
     where o.yield_g_per_plant is not null
  ),
  metrics as (
    select
      (select round(avg(v), 1) from rating_vals) as rating,
      (select round(avg(v))::smallint from sativa_vals) as sativa_ratio,
      (select case
                when m.v is null then null
                when m.v <= 1.5 then 'low'::odor_level
                when m.v <= 2.5 then 'medium'::odor_level
                else 'high'::odor_level
              end
         from (
           select percentile_cont(0.5) within group (order by v) as v
             from odor_vals
         ) m) as odor_level,
      (select case
                when total > 0 then round(easy * 100.0 / total, 2)
              end
         from ease_counts) as ease_easy,
      (select case
                when total > 0 then round(medium * 100.0 / total, 2)
              end
         from ease_counts) as ease_medium,
      (select case
                when total > 0 then round(
                  100 - round(easy * 100.0 / total, 2)
                      - round(medium * 100.0 / total, 2), 2)
              end
         from ease_counts) as ease_hard,
      (select round((percentile_cont(0.5) within group (order by v))::numeric, 1)
         from duration_vals) as duration_weeks,
      (select round((percentile_cont(0.5) within group (order by v))::numeric, 1)
         from height_vals) as height_cm,
      (select round((percentile_cont(0.5) within group (order by v))::numeric, 1)
         from indoor_m2_vals) as yield_indoor_g_m2,
      (select round((percentile_cont(0.5) within group (order by v))::numeric, 1)
         from plant_yield_vals) as yield_outdoor_g_plant
  )
  update strains s
     set rating = m.rating,
         sativa_ratio = m.sativa_ratio,
         odor_level = m.odor_level,
         ease_easy = m.ease_easy,
         ease_medium = m.ease_medium,
         ease_hard = m.ease_hard,
         duration_weeks = m.duration_weeks,
         height_cm = m.height_cm,
         yield_indoor_g_m2 = m.yield_indoor_g_m2,
         yield_outdoor_g_plant = m.yield_outdoor_g_plant,
         updated_at = now()
    from metrics m
   where s.id = p_strain_id;

  delete from strain_traits where strain_id = p_strain_id;

  insert into strain_traits (strain_id, trait_key, weight)
  select p_strain_id,
         trait_key,
         sum(weight)::numeric(10, 4)
    from (
      select kv.key::text as trait_key, kv.value::numeric as weight
        from strain_source_stats s,
             lateral jsonb_each_text(s.trait_counts) as kv(key, value)
       where s.strain_id = p_strain_id
      union all
      select t.trait_key, count(distinct o.id)::numeric
        from strain_opinions o
        join opinion_traits t on t.opinion_id = o.id
       where o.strain_id = p_strain_id
         and o.origin = 'user'
         and o.status = 'approved'
         and o.deleted_at is null
         and (t.trait_key like 'flavor:%' or t.trait_key like 'effect:%')
         and t.sentiment in ('liked', 'experienced')
       group by t.trait_key
    ) combined
   group by trait_key
  having sum(weight) > 0;
end;
$$;

-- Existing legacy-derived catalog values were based on rows just deleted;
-- recompute from whatever source stats/user opinions remain. The importer
-- repopulates strain_source_stats on its next sync.
do $$
begin
  perform refresh_all_strain_aggregates();
end;
$$;
