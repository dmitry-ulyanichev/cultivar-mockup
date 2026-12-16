import 'server-only';
import { query } from './db';

export interface CatalogStrain {
  id: string;
  legacyId: string;
  name: string;
  slug: string;
  breeder: string;
  breederCode: string;
  breederSlug: string;
  seedType: string | null;
  geneticsType: string | null;
  sativaRatio: number | null;
  rating: number | null;
  popularityViews: number;
  odorLevel: string | null;
  easeEasy: number | null;
  durationWeeks: number | null;
  heightCm: number | null;
  yieldIndoorGm2: number | null;
  yieldOutdoorGPlant: number | null;
  shortNote: string | null;
  tags: string[];
}

interface StrainRow {
  id: string;
  legacy_id: string;
  name: string;
  slug: string;
  breeder: string;
  breeder_code: string;
  breeder_slug: string;
  seed_type: string | null;
  genetics_type: string | null;
  sativa_ratio: number | null;
  rating: string | null;
  popularity_views: number;
  odor_level: string | null;
  ease_easy: string | null;
  duration_weeks: string | null;
  height_cm: string | null;
  yield_indoor_g_m2: string | null;
  yield_outdoor_g_plant: string | null;
  short_note: string | null;
  tags: string[];
}

const num = (value: string | null) => (value === null ? null : Number(value));

function mapRow(row: StrainRow): CatalogStrain {
  return {
    id: row.id,
    legacyId: row.legacy_id,
    name: row.name,
    slug: row.slug,
    breeder: row.breeder,
    breederCode: row.breeder_code,
    breederSlug: row.breeder_slug,
    seedType: row.seed_type,
    geneticsType: row.genetics_type,
    sativaRatio: row.sativa_ratio,
    rating: num(row.rating),
    popularityViews: row.popularity_views,
    odorLevel: row.odor_level,
    easeEasy: num(row.ease_easy),
    durationWeeks: num(row.duration_weeks),
    heightCm: num(row.height_cm),
    yieldIndoorGm2: num(row.yield_indoor_g_m2),
    yieldOutdoorGPlant: num(row.yield_outdoor_g_plant),
    shortNote: row.short_note,
    tags: row.tags ?? [],
  };
}

const SELECT = `
  select s.id, s.legacy_id, s.name, s.slug,
         b.name as breeder, b.code as breeder_code, b.slug as breeder_slug,
         s.seed_type, s.genetics_type, s.sativa_ratio, s.rating,
         s.popularity_views, s.odor_level, s.ease_easy,
         s.duration_weeks, s.height_cm,
         s.yield_indoor_g_m2, s.yield_outdoor_g_plant,
         s.short_note, s.tags
    from strains s
    join breeders b on b.id = s.breeder_id
`;

export async function getStrainByLegacyId(
  legacyId: string
): Promise<CatalogStrain | null> {
  const rows = await query<StrainRow>(`${SELECT} where s.legacy_id = $1`, [
    legacyId,
  ]);
  const row = rows[0];
  return row ? mapRow(row) : null;
}

export async function getStrainBySlug(
  slug: string
): Promise<CatalogStrain | null> {
  const rows = await query<StrainRow>(`${SELECT} where s.slug = $1`, [slug]);
  const row = rows[0];
  return row ? mapRow(row) : null;
}

export async function getStrainsByIds(ids: string[]): Promise<CatalogStrain[]> {
  if (ids.length === 0) return [];
  const rows = await query<StrainRow>(
    `${SELECT} where s.id = any($1::uuid[])`,
    [ids]
  );
  return rows.map(mapRow);
}

export async function getPopularStrains(limit = 12): Promise<CatalogStrain[]> {
  const rows = await query<StrainRow>(
    `${SELECT} order by s.popularity_views desc limit $1`,
    [limit]
  );
  return rows.map(mapRow);
}
