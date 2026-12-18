-- Catalog aggregates derived from opinions.
--
-- Importer legacy rows and approved user reviews carry equal weight. A strain
-- row keeps the precomputed summary the finder scores against; call this
-- function whenever the effective approved-opinion set for that strain changes
-- (importer sync, review approval, or later edits/takedowns).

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

  with active as materialized (
    select *
      from strain_opinions o
     where o.strain_id = p_strain_id
       and o.status = 'approved'
       and o.deleted_at is null
  ),
  ease as (
    select
      count(*) filter (where grow_difficulty = 'easy') as easy,
      count(*) filter (where grow_difficulty = 'medium') as medium,
      count(*) as total
      from active
     where grow_difficulty is not null
  ),
  odor as (
    select percentile_cont(0.5) within group (
             order by case odor_level
               when 'low' then 1
               when 'medium' then 2
               when 'high' then 3
             end
           ) as v
      from active
     where odor_level is not null
  ),
  metrics as (
    select
      (select round(avg(rating), 1)
         from active where rating is not null) as rating,
      (select round(avg(sativa_perceived_pct))::smallint
         from active where sativa_perceived_pct is not null) as sativa_ratio,
      (select case
                when v is null then null
                when v <= 1.5 then 'low'::odor_level
                when v <= 2.5 then 'medium'::odor_level
                else 'high'::odor_level
              end
         from odor) as odor_level,
      (select case
                when total > 0 then round(easy * 100.0 / total, 2)
              end
         from ease) as ease_easy,
      (select case
                when total > 0 then round(medium * 100.0 / total, 2)
              end
         from ease) as ease_medium,
      (select case
                when total > 0 then round(
                  100 - round(easy * 100.0 / total, 2)
                      - round(medium * 100.0 / total, 2), 2)
              end
         from ease) as ease_hard,
      (select case
                when v_seed_type = 'Autoflower' then
                  round((percentile_cont(0.5) within group (order by cycle_days))::numeric / 7.0, 1)
                when v_seed_type = 'Photoperiod' then
                  round((percentile_cont(0.5) within group (order by flower_days))::numeric / 7.0, 1)
                else null
              end
         from active) as duration_weeks,
      (select round(percentile_cont(0.5) within group (order by mature_height_cm)::numeric, 1)
         from active where mature_height_cm is not null) as height_cm,
      (select round(percentile_cont(0.5) within group (order by yield_g_per_m2)::numeric, 1)
         from active
        where environment = 'indoor' and yield_g_per_m2 is not null) as yield_indoor_g_m2,
      -- The catalog's per-plant yield metric (shown as g/plant everywhere);
      -- source qualifying harvests are mostly indoor, so do not restrict to
      -- outdoor only.
      (select round(percentile_cont(0.5) within group (order by yield_g_per_plant)::numeric, 1)
         from active where yield_g_per_plant is not null) as yield_outdoor_g_plant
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
         t.trait_key,
         count(distinct o.id)::numeric(10, 4)
    from strain_opinions o
    join opinion_traits t on t.opinion_id = o.id
   where o.strain_id = p_strain_id
     and o.status = 'approved'
     and o.deleted_at is null
     and (t.trait_key like 'flavor:%' or t.trait_key like 'effect:%')
     and t.sentiment in ('liked', 'experienced')
   group by t.trait_key;
end;
$$;

create or replace function refresh_all_strain_aggregates()
returns integer
language plpgsql
as $$
declare
  r record;
  n integer := 0;
begin
  for r in select id from strains loop
    perform refresh_strain_aggregates(r.id);
    n := n + 1;
  end loop;
  return n;
end;
$$;
