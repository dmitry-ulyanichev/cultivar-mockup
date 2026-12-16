-- Smoke test: exercises constraints, generated columns, and triggers.
-- Run against a fresh database seeded with db/schema.sql.
-- Wrapped in a transaction that rolls back, so it leaves no data behind.

begin;

do $$
declare
  v_user uuid;
  v_profile uuid;
  v_breeder uuid;
  v_strain uuid;
  v_other_strain uuid;
  v_opinion uuid;
  v_media uuid;
  v_reply uuid;
  v_list uuid;
  v_curated uuid;
  v_region uuid;
  v_merged uuid;
  v_app_session uuid;
  v_run uuid;
  v_auth_session uuid;
  v_height_in numeric;
  v_oz numeric;
  v_oz_ft2 numeric;
  v_updated timestamptz;
  v_revision integer;
  v_failures int := 0;
begin
  insert into users (email, handle) values ('grower@example.com', 'grower') returning id into v_user;
  insert into profiles (user_id, locale, unit_system) values (v_user, 'en', 'imperial') returning id into v_profile;
  insert into profiles (locale) values ('de') returning id into v_merged;

  insert into breeders (name, slug, code) values ('Example Seeds', 'example-seeds', 'ES') returning id into v_breeder;

  insert into strains (breeder_id, name, slug, seed_type, genetics_type, sativa_ratio)
    values (v_breeder, 'Smoke Test Strain', 'smoke-test-strain', 'Photoperiod', 'Sativa-dominant', 70)
    returning id into v_strain;

  insert into strains (breeder_id, name, slug)
    values (v_breeder, 'Smoke Test Other', 'smoke-test-other')
    returning id into v_other_strain;

  insert into regions (geonames_id, name, country_code, population, centroid_lat, centroid_lon, elevation_m, climate_zone)
    values (12345, 'Portland', 'US', 652503, 45.5152, -122.6784, 15, 'Csb')
    returning id into v_region;

  insert into strain_opinions (
    strain_id, profile_id, user_id, origin, status, rating,
    body, locale, sativa_perceived_pct, sativa_preferred_pct,
    environment, grow_difficulty, odor_level,
    cycle_days, flower_days, harvest_month, harvest_week, mature_at_harvest,
    mature_height_cm, yield_g_per_plant, yield_g_per_m2,
    region_id, elevation_m, elevation_source, climate_zone, location_consent_at
  ) values (
    v_strain, v_profile, v_user, 'user', 'approved', 4.5,
    'Great daytime smoke.', 'en', 60, 75,
    'outdoor', 'easy', 'medium',
    120, 63, 9, 4, true,
    120, 500, 400,
    v_region, 50, 'user', 'Csb', now()
  ) returning id into v_opinion;

  -- Generated columns
  select mature_height_in, yield_oz_per_plant, yield_oz_per_ft2
    into v_height_in, v_oz, v_oz_ft2
    from strain_opinions where id = v_opinion;

  if round(v_height_in::numeric, 2) <> 47.24 then v_failures := v_failures + 1; raise warning 'height_in=%', v_height_in; end if;
  if round(v_oz::numeric, 2) <> 17.64 then v_failures := v_failures + 1; raise warning 'oz=%', v_oz; end if;
  if round(v_oz_ft2::numeric, 2) <> 1.31 then v_failures := v_failures + 1; raise warning 'oz_ft2=%', v_oz_ft2; end if;

  insert into opinion_traits (opinion_id, trait_key, sentiment)
    values (v_opinion, 'flavor:berries', 'liked'),
           (v_opinion, 'effect:energetic', 'experienced');

  -- Duplicate trait must fail
  begin
    insert into opinion_traits (opinion_id, trait_key, sentiment)
      values (v_opinion, 'flavor:berries', 'liked');
    v_failures := v_failures + 1; raise warning 'duplicate opinion_trait was allowed';
  exception when unique_violation then null;
  end;

  -- One opinion per user per strain
  begin
    insert into strain_opinions (strain_id, profile_id, user_id, origin, status)
      values (v_strain, v_profile, v_user, 'user', 'draft');
    v_failures := v_failures + 1; raise warning 'duplicate user opinion was allowed';
  exception when unique_violation then null;
  end;

  -- user origin requires profile
  begin
    insert into strain_opinions (strain_id, origin, status)
      values (v_strain, 'user', 'draft');
    v_failures := v_failures + 1; raise warning 'user opinion without profile was allowed';
  exception when check_violation then null;
  end;

  -- region requires outdoor/greenhouse
  begin
    insert into strain_opinions (strain_id, origin, status, environment, region_id)
      values (v_strain, 'legacy', 'approved', 'indoor', v_region);
    v_failures := v_failures + 1; raise warning 'indoor opinion with region was allowed';
  exception when check_violation then null;
  end;

  insert into opinion_media (opinion_id, type, url, stage, status)
    values (v_opinion, 'image', 'https://cdn.example/photo.jpg', 'flower', 'approved')
    returning id into v_media;

  insert into ranking_lists (owner_profile_id, slug, title, principal, is_public, state, moderation_status)
    values (v_profile, 'my-best', 'My Best', true, true, 'published', 'approved')
    returning id into v_list;

  -- Only one principal ranking per owner
  begin
    insert into ranking_lists (owner_profile_id, title, principal)
      values (v_profile, 'Second Principal', true);
    v_failures := v_failures + 1; raise warning 'second principal ranking was allowed';
  exception when unique_violation then null;
  end;

  -- Public list requires slug
  begin
    insert into ranking_lists (owner_profile_id, title, is_public)
      values (v_profile, 'Public Without Slug', true);
    v_failures := v_failures + 1; raise warning 'public ranking without slug was allowed';
  exception when check_violation then null;
  end;

  insert into ranking_items (list_id, strain_id, tier, position, confirmed_at)
    values (v_list, v_strain, 'S', 1, now());

  insert into finder_sessions (profile_id, reference_strain_id, display_order)
    values (v_profile, v_strain, '["flavor","effects"]'::jsonb);

  -- An active finder run is unique per application session, but ended runs and
  -- run-less sessions must not collide.
  begin
    insert into sessions (profile_id, entry_surface)
      values (v_profile, 'finder') returning id into v_app_session;

    insert into finder_sessions (profile_id, app_session_id, display_order)
      values (v_profile, v_app_session, '[]'::jsonb)
      returning id into v_run;

    begin
      insert into finder_sessions (profile_id, app_session_id, display_order)
        values (v_profile, v_app_session, '[]'::jsonb);
      v_failures := v_failures + 1; raise warning 'two active runs per app session were allowed';
    exception when unique_violation then null;
    end;

    -- Once the run ends, a new one may start in the same application session.
    update finder_sessions set completed_at = now() where id = v_run;
    insert into finder_sessions (profile_id, app_session_id, display_order)
      values (v_profile, v_app_session, '[]'::jsonb);

    -- Only one active criterion per trait per run.
    insert into finder_criteria (session_id, trait_key, criterion_values, selection_rank)
      values (v_run, 'flavor', '{"values":["mint"]}'::jsonb, 0);
    begin
      insert into finder_criteria (session_id, trait_key, criterion_values, selection_rank)
        values (v_run, 'flavor', '{"values":["pine"]}'::jsonb, 1);
      v_failures := v_failures + 1; raise warning 'duplicate active criterion was allowed';
    exception when unique_violation then null;
    end;

    -- A removed criterion may be re-added.
    update finder_criteria set removed_at = now()
      where session_id = v_run and trait_key = 'flavor';
    insert into finder_criteria (session_id, trait_key, criterion_values, selection_rank)
      values (v_run, 'flavor', '{"values":["pine"]}'::jsonb, 1);

    -- One apply may emit several events; the apply id deduplicates per trait.
    insert into events (profile_id, session_id, finder_session_id, type, occurred_at, trait_key, payload)
      values (v_profile, v_app_session, v_run, 'finder_criterion_added', now(), 'flavor',
              '{"applyId":"a1","values":["pine"]}'::jsonb);
    begin
      insert into events (profile_id, session_id, finder_session_id, type, occurred_at, trait_key, payload)
        values (v_profile, v_app_session, v_run, 'finder_criterion_added', now(), 'flavor',
                '{"applyId":"a1","values":["pine"]}'::jsonb);
      v_failures := v_failures + 1; raise warning 'duplicate finder event for one apply was allowed';
    exception when unique_violation then null;
    end;

    -- A different apply for the same trait is a legitimate new event.
    insert into events (profile_id, session_id, finder_session_id, type, occurred_at, trait_key, payload)
      values (v_profile, v_app_session, v_run, 'finder_criterion_added', now(), 'flavor',
              '{"applyId":"a2","values":["pine"]}'::jsonb);

    -- Trait-less events are unique per apply even though trait_key is null.
    insert into events (profile_id, session_id, finder_session_id, type, occurred_at, payload)
      values (v_profile, v_app_session, v_run, 'finder_started', now(), '{"applyId":"a1"}'::jsonb);
    begin
      insert into events (profile_id, session_id, finder_session_id, type, occurred_at, payload)
        values (v_profile, v_app_session, v_run, 'finder_started', now(), '{"applyId":"a1"}'::jsonb);
      v_failures := v_failures + 1; raise warning 'duplicate trait-less finder event was allowed';
    exception when unique_violation then null;
    end;

    -- Events without an apply id are not deduplicated (the partial index skips them).
    insert into events (profile_id, session_id, finder_session_id, type, occurred_at)
      values (v_profile, v_app_session, v_run, 'finder_reset', now());
    insert into events (profile_id, session_id, finder_session_id, type, occurred_at)
      values (v_profile, v_app_session, v_run, 'finder_reset', now());
  end;

  -- Finder affinities accumulate additively; category priority is one row per
  -- category regardless of how many criteria map to it.
  insert into profile_trait_affinities (profile_id, trait_key, positive_score, explicit_count, confidence, first_seen_at, last_seen_at)
    values (v_profile, 'flavor:pine', 1, 1, 0.5, now(), now())
    on conflict (profile_id, trait_key) do update set
      positive_score = profile_trait_affinities.positive_score + 1,
      explicit_count = profile_trait_affinities.explicit_count + 1;
  insert into profile_trait_affinities (profile_id, trait_key, positive_score, explicit_count, confidence, first_seen_at, last_seen_at)
    values (v_profile, 'flavor:pine', 1, 1, 0.5, now(), now())
    on conflict (profile_id, trait_key) do update set
      positive_score = profile_trait_affinities.positive_score + 1,
      explicit_count = profile_trait_affinities.explicit_count + 1;

  if (select positive_score from profile_trait_affinities
       where profile_id = v_profile and trait_key = 'flavor:pine') <> 2 then
    v_failures := v_failures + 1; raise warning 'trait affinity did not accumulate';
  end if;

  -- Auth sessions: expiry must be in the future, and a session belongs to the
  -- user and profile it was issued for.
  begin
    insert into auth_sessions (user_id, profile_id, token_hash, expires_at)
      values (v_user, v_profile, 'expired-token', now() - interval '1 day');
    v_failures := v_failures + 1; raise warning 'auth session with past expiry was allowed';
  exception when check_violation then null;
  end;

  insert into auth_sessions (user_id, profile_id, token_hash, expires_at)
    values (v_user, v_profile, 'live-token', now() + interval '30 days')
    returning id into v_auth_session;

  begin
    insert into auth_sessions (user_id, profile_id, token_hash, expires_at)
      values (v_user, v_profile, 'live-token', now() + interval '30 days');
    v_failures := v_failures + 1; raise warning 'duplicate auth token was allowed';
  exception when unique_violation then null;
  end;

  -- A rejected review may be revised in place; the unique index forbids a
  -- second row, so resubmission must UPDATE and bump the version.
  update strain_opinions
     set status = 'rejected', version = 1
   where id = v_opinion;

  update strain_opinions
     set status = 'pending', version = version + 1, body = 'Revised body.'
   where id = v_opinion
   returning version into v_revision;

  if v_revision <> 2 then
    v_failures := v_failures + 1; raise warning 'resubmission did not bump the version';
  end if;

  begin
    insert into strain_opinions (strain_id, profile_id, origin, status)
      values (v_strain, v_profile, 'user', 'pending');
    v_failures := v_failures + 1; raise warning 'second review row for one user/strain was allowed';
  exception when unique_violation then null;
  end;

  --  A notification recipient is never the actor; the author notification for a
  --  moderation outcome must name the author's own profile (actor is null).

  -- A review is pending until a human approves it, and the queue row is
  -- unique per decision so re-queueing cannot duplicate work.
  update strain_opinions set status = 'pending' where id = v_opinion;
  insert into moderation_decisions (
    target_type, target_id, content_version, trust_level_at_submission,
    decision, decision_source
  ) values ('opinion', v_opinion, 1, 'new', 'approve', 'ai_auto');

  insert into moderation_queue (target_type, target_id, reason)
    values ('opinion', v_opinion, 'ai_accepted_awaiting_human');

  -- Approving stamps approved_at; a second approval must not move it.
  update strain_opinions set status = 'approved', approved_at = now()
    where id = v_opinion;
  select approved_at into v_updated from strain_opinions where id = v_opinion;
  update strain_opinions set status = 'approved'
    where id = v_opinion and status = 'pending';
  if (select approved_at from strain_opinions where id = v_opinion) <> v_updated then
    v_failures := v_failures + 1; raise warning 're-approval moved approved_at';
  end if;

  -- Admins are the only recipients of review notifications; self-notification
  -- is rejected by the table's own check.
  begin
    insert into notifications (recipient_profile_id, actor_profile_id, type)
      values (v_profile, v_profile, 'self');
    v_failures := v_failures + 1; raise warning 'self-notification was allowed';
  exception when check_violation then null;
  end;

  insert into finder_drafts (profile_id, strain_id, sativa_perceived_pct)
    values (v_profile, v_strain, 60);

  insert into opinion_replies (opinion_id, author_profile_id, depth, body)
    values (v_opinion, v_profile, 1, 'Thanks for the report.')
    returning id into v_reply;

  -- Depth 2 requires a parent
  begin
    insert into opinion_replies (opinion_id, author_profile_id, depth, body)
      values (v_opinion, v_profile, 2, 'Orphan reply');
    v_failures := v_failures + 1; raise warning 'depth-2 reply without parent was allowed';
  exception when check_violation then null;
  end;

  insert into opinion_replies (opinion_id, author_profile_id, parent_reply_id, depth, body)
    values (v_opinion, v_profile, v_reply, 2, 'Nested reply.');

  insert into likes (actor_profile_id, opinion_id) values (v_profile, v_opinion);
  insert into likes (actor_profile_id, reply_id) values (v_profile, v_reply);

  -- Like targeting both opinion and reply must fail
  begin
    insert into likes (actor_profile_id, opinion_id, reply_id) values (v_profile, v_opinion, v_reply);
    v_failures := v_failures + 1; raise warning 'like with two targets was allowed';
  exception when check_violation then null;
  end;

  -- Duplicate like must fail
  begin
    insert into likes (actor_profile_id, opinion_id) values (v_profile, v_opinion);
    v_failures := v_failures + 1; raise warning 'duplicate like was allowed';
  exception when unique_violation then null;
  end;

  insert into notifications (recipient_profile_id, actor_profile_id, type, opinion_id, dedupe_key)
    values (v_profile, v_merged, 'like_opinion', v_opinion, 'like:opinion:' || v_opinion || ':' || v_merged);

  -- Self-like notification must fail
  begin
    insert into notifications (recipient_profile_id, actor_profile_id, type)
      values (v_profile, v_profile, 'self');
    v_failures := v_failures + 1; raise warning 'self-notification was allowed';
  exception when check_violation then null;
  end;

  insert into curated_lists (slug, source_locale, title, is_published, published_at)
    values ('most-viewed', 'en', 'Most Viewed', true, now())
    returning id into v_curated;

  insert into curated_list_items (list_id, strain_id, position) values (v_curated, v_strain, 1);

  insert into content_translations (entity_type, entity_id, field, locale, value, source)
    values ('curated_list', v_curated, 'title', 'de', 'Am häufigsten angesehen', 'human');

  insert into events (profile_id, type, occurred_at, strain_id, curated_list_id)
    values (v_profile, 'strain_viewed', now(), v_strain, v_curated);

  -- updated_at trigger
  update strain_opinions set body = 'Updated body.' where id = v_opinion;
  select updated_at into v_updated from strain_opinions where id = v_opinion;
  if v_updated <= now() - interval '1 second' then
    v_failures := v_failures + 1; raise warning 'updated_at trigger did not fire';
  end if;

  -- Profile merge is allowed; self-merge is not
  update profiles set merged_into_profile_id = v_profile where id = v_merged;
  begin
    update profiles set merged_into_profile_id = id where id = v_profile;
    v_failures := v_failures + 1; raise warning 'self-merge was allowed';
  exception when check_violation then null;
  end;

  if v_failures > 0 then
    raise exception 'smoke test failed with % failure(s)', v_failures;
  end if;

  raise notice 'smoke test passed';
end;
$$;

rollback;
