import afghanColaImg from '../assets/images/gallery_afghan_cola_1796035540590.jpg';
import tentCanopyImg from '../assets/images/gallery_tent_canopy_1796035539401.jpg';
import curedBudsImg from '../assets/images/gallery_cured_buds_1796035541098.jpg';
import purpleFrostImg from '../assets/images/gallery_purple_frost_1796035542018.jpg';
import { StrainReview } from '../types/strain';

export const SAMPLE_UPLOAD_MEDIA = [
  {
    label: 'Harvest cola macro',
    url: afghanColaImg,
    stage: 'Harvest · Week 11',
  },
  {
    label: 'Indoor tent canopy',
    url: tentCanopyImg,
    stage: 'Late flower · Week 9',
  },
  {
    label: 'Cured jar buds',
    url: curedBudsImg,
    stage: 'After 4-week cure',
  },
  {
    label: 'Frosty purple top',
    url: purpleFrostImg,
    stage: 'Pre-harvest macro',
  },
];

/**
 * Seeded community reviews + grower media for selected showcase strains.
 * Most strains intentionally start without community gallery items so both
 * populated and empty gallery/review layouts can be inspected cleanly.
 */
export const INITIAL_COMMUNITY_REVIEWS: StrainReview[] = [
  {
    id: 'rev-ak-1',
    strainId: 'afghan-kush-auto-fb',
    authorHandle: 'maren_grows',
    authorSince: 'Member since 2024',
    createdAt: 'Nov 14, 2026',
    rating: 5,
    text: 'Rock-solid little bush in a 60×60 tent. Responded calmly to light leaf tucking and never complained even when room temps dipped to 19°C overnight. After a month in glass jars the hash-like earthy pine hits first, followed by a heavy, quiet evening unwind.',
    media: [
      {
        id: 'med-ak-1a',
        type: 'photo',
        url: afghanColaImg,
        caption: 'Main cola at day 77 right before chop — dense amber pistils.',
        stage: 'Harvest · Week 11',
        authorHandle: 'maren_grows',
        createdAt: 'Nov 14, 2026',
      },
      {
        id: 'med-ak-1b',
        type: 'photo',
        url: curedBudsImg,
        caption: 'Trimmed buds after 4 weeks curing at 62% RH.',
        stage: 'Cured flower',
        authorHandle: 'maren_grows',
        createdAt: 'Nov 14, 2026',
      },
    ],
    structured: {
      flavors: ['Earthy', 'Woody', 'Pine'],
      effects: ['Relaxed', 'Sleepy', 'Hungry'],
      indicaPercent: 85,
      environment: 'Indoor',
      ease: 'Easy',
      durationWeeks: 11,
      yieldGPlant: 86,
      heightCm: 74,
      odor: 'Strong',
    },
    status: 'approved',
  },
  {
    id: 'rev-ak-2',
    strainId: 'afghan-kush-auto-fb',
    authorHandle: 'tomas_k',
    authorSince: 'Member since 2025',
    createdAt: 'Oct 28, 2026',
    rating: 5,
    text: 'Grew two side by side under a 150W board in 11L fabric pots. Both finished compact and practically identical in structure. Carbon filter is definitely needed from week 6 onward — pungent cedar and sweet hash aroma fills the room fast.',
    media: [
      {
        id: 'med-ak-2a',
        type: 'video',
        url: tentCanopyImg,
        posterUrl: tentCanopyImg,
        durationLabel: '0:24',
        caption: 'Quick canopy walk-through at week 9 before flush.',
        stage: 'Late flower · Week 9',
        authorHandle: 'tomas_k',
        createdAt: 'Oct 28, 2026',
      },
    ],
    structured: {
      flavors: ['Earthy', 'Pungent', 'Sweet'],
      effects: ['Relaxed', 'Happy', 'Sleepy'],
      indicaPercent: 80,
      environment: 'Indoor',
      ease: 'Easy',
      durationWeeks: 12,
      yieldGPlant: 92,
      heightCm: 78,
      odor: 'Strong',
    },
    status: 'approved',
  },
  {
    id: 'rev-ak-3',
    strainId: 'afghan-kush-auto-fb',
    authorHandle: 'devon_v',
    authorSince: 'Member since 2025',
    createdAt: 'Oct 9, 2026',
    rating: 4,
    text: 'Smooth, old-school indica evening smoke — not overly racy at all. Slight sweet citrus edge on the exhale before the woody kush takes over. Only docked half a point in my head because it makes me raid the kitchen every single time.',
    media: [],
    structured: {
      flavors: ['Woody', 'Sweet', 'Citrus'],
      effects: ['Relaxed', 'Hungry', 'Euphoric'],
      indicaPercent: 75,
    },
    status: 'approved',
  },
  {
    id: 'rev-gc-1',
    strainId: 'gorilla-cookies-auto-fb',
    authorHandle: 'kieran_soil',
    authorSince: 'Member since 2024',
    createdAt: 'Nov 19, 2026',
    rating: 5,
    text: 'Heaviest resin coverage I have pulled from an auto in living soil. Handled aggressive LST without stalling and packed dense golf-ball lowers all the way down the branches.',
    media: [
      {
        id: 'med-gc-1a',
        type: 'photo',
        url: tentCanopyImg,
        caption: 'Day 65 canopy fill under warm-white LED.',
        stage: 'Week 9 · Indoor',
        authorHandle: 'kieran_soil',
        createdAt: 'Nov 19, 2026',
      },
      {
        id: 'med-gc-1b',
        type: 'photo',
        url: curedBudsImg,
        caption: 'Dense, cookie-dough aroma right out of the curing jar.',
        stage: 'Cured flower',
        authorHandle: 'kieran_soil',
        createdAt: 'Nov 19, 2026',
      },
    ],
    structured: {
      flavors: ['Sweet', 'Earthy', 'Diesel'],
      effects: ['Euphoric', 'Relaxed', 'Happy'],
      indicaPercent: 55,
      environment: 'Indoor',
      ease: 'Easy',
      durationWeeks: 10.5,
      yieldGPlant: 128,
      heightCm: 96,
      odor: 'Strong',
    },
    status: 'approved',
  },
  {
    id: 'rev-pl-1',
    strainId: 'purple-lemonade-auto-fb',
    authorHandle: 'nina_balcony',
    authorSince: 'Member since 2025',
    createdAt: 'Nov 3, 2026',
    rating: 5,
    text: 'Turned deep plum by week 7 even without cold nights. Bright lemon zest aroma with an easygoing daytime lift that stays clear-headed.',
    media: [
      {
        id: 'med-pl-1a',
        type: 'photo',
        url: purpleFrostImg,
        caption: 'Week 8 natural plum hues right before harvest.',
        stage: 'Pre-harvest macro',
        authorHandle: 'nina_balcony',
        createdAt: 'Nov 3, 2026',
      },
    ],
    structured: {
      flavors: ['Citrus', 'Sweet', 'Sour'],
      effects: ['Uplifted', 'Happy', 'Relaxed'],
      indicaPercent: 60,
      environment: 'Outdoor',
      ease: 'Easy',
      durationWeeks: 10,
      yieldGPlant: 95,
      heightCm: 88,
      odor: 'Medium',
    },
    status: 'approved',
  },
];
