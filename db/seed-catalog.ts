/**
 * Seeds the catalog from the design mockup.
 *
 * The mockup is the source of the initial strains. This is a one-time import,
 * not a runtime dependency: it reads the mockup module directly so the data
 * does not have to be copied by hand.
 *
 *   npm run db:seed
 */

import { STRAINS } from '../mockup/src/data/strains';
import { getPool } from '../lib/db';

const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-');

const traitKey = (family: 'flavor' | 'effect', label: string) =>
  `${family}:${slugify(label)}`;

async function main() {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('begin');

    // Idempotent: rebuilds the catalog without touching user data.
    await client.query('delete from strain_traits');
    await client.query('delete from strains');
    await client.query('delete from breeders');

    const breeders = new Map<string, string>();

    for (const strain of STRAINS) {
      let breederId = breeders.get(strain.breederName);

      if (!breederId) {
        const { rows } = await client.query<{ id: string }>(
          `insert into breeders (name, slug, code) values ($1, $2, $3)
           on conflict (slug) do update
             set name = excluded.name,
                 code = excluded.code
           returning id`,
          [strain.breederName, slugify(strain.breederName), strain.breederCode]
        );
        breederId = rows[0].id;
        breeders.set(strain.breederName, breederId);
      }

      const { rows } = await client.query<{ id: string }>(
        `insert into strains (
           breeder_id, name, slug, seed_type, genetics_type, sativa_ratio,
           legacy_id, rating, popularity_views, trending_score, odor_level,
           ease_easy, ease_medium, ease_hard,
           duration_weeks, height_cm, yield_indoor_g_m2, yield_outdoor_g_plant,
           short_note, tags
         ) values (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10, $11,
           $12, $13, $14,
           $15, $16, $17, $18,
           $19, $20
         )
         returning id`,
        [
          breederId,
          strain.name,
          slugify(strain.name),
          strain.seedType,
          strain.geneticsType,
          strain.sativaRatio,
          strain.id,
          strain.rating,
          strain.popularityViews,
          strain.trendingScore,
          strain.odorLevel.toLowerCase(),
          strain.easeOfGrowing.easy,
          strain.easeOfGrowing.medium,
          strain.easeOfGrowing.hard,
          strain.durationWeeks.median,
          strain.heightCm.median,
          strain.yieldIndoorGm2.median,
          strain.yieldOutdoorGPlant.median,
          strain.shortNote,
          strain.tags,
        ]
      );

      const strainId = rows[0].id;

      const traits: Array<[string, number]> = [
        ...Object.entries(strain.flavorProfile).map(
          ([flavor, value]) =>
            [traitKey('flavor', flavor), value ?? 0] as [string, number]
        ),
        ...Object.entries(strain.effectsProfile).map(
          ([effect, value]) =>
            [traitKey('effect', effect), value ?? 0] as [string, number]
        ),
      ];

      for (const [key, weight] of traits) {
        await client.query(
          `insert into strain_traits (strain_id, trait_key, weight)
           values ($1, $2, $3)
           on conflict (strain_id, trait_key) do update set weight = excluded.weight`,
          [strainId, key, weight]
        );
      }
    }

    await client.query('commit');

    const counts = await client.query<{ strains: string; traits: string }>(
      `select
         (select count(*)::text from strains)       as strains,
         (select count(*)::text from strain_traits) as traits`
    );

    console.log(
      `seeded ${counts.rows[0].strains} strains, ${counts.rows[0].traits} traits, ${breeders.size} breeders`
    );
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
