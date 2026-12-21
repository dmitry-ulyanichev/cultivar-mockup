'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { useActionState } from 'react';
import Link from 'next/link';
import { FINDER_OPTIONS, FLAVOR_SWATCHES } from '@/lib/finder/options';
import { MEDIA_LIMITS } from '@/lib/media-upload-limits';
import { strainPath, type ReviewFocus } from '@/lib/strain-url';
import {
  submitReviewAction,
  type ReviewFormState,
} from '../review-actions';

/**
 * Dedicated leave-a-review composer, ported from the mockup's StrainReviewView.
 *
 * Wired to the real moderation-backed submission action: the review starts in
 * `pending` status and only appears publicly once a moderator approves it.
 */

const initial: ReviewFormState = { status: 'idle', message: null };

type FlavorValue = (typeof FINDER_OPTIONS.flavor.values)[number]['value'];
type EffectValue = (typeof FINDER_OPTIONS.effects.values)[number]['value'];

type Structured = {
  flavors?: string[];
  effects?: string[];
  indicaPercent?: number;
  environment?: 'Indoor' | 'Outdoor' | 'Greenhouse';
  ease?: 'Easy' | 'Medium' | 'Hard';
  durationWeeks?: number;
  yieldGPlant?: number;
  heightCm?: number;
  odor?: 'Weak' | 'Medium' | 'Strong';
};

type DialogStepKey =
  | 'flavors'
  | 'effects'
  | 'indicaPercent'
  | 'environment'
  | 'ease'
  | 'durationWeeks'
  | 'yieldGPlant'
  | 'heightCm'
  | 'odor';

const DIALOG_STEPS: DialogStepKey[] = [
  'flavors',
  'effects',
  'indicaPercent',
  'environment',
  'ease',
  'durationWeeks',
  'yieldGPlant',
  'heightCm',
  'odor',
];

const GROW_ONLY_STEPS: DialogStepKey[] = [
  'ease',
  'durationWeeks',
  'yieldGPlant',
  'heightCm',
  'odor',
];

const STAR_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Below average',
  3: 'Average',
  4: 'Good',
  5: 'Excellent',
};

const titleCase = (value: string) =>
  value.length > 0 ? value[0].toUpperCase() + value.slice(1) : value;

function formatBalance(indicaPercent: number): string {
  const sativa = 100 - indicaPercent;
  if (indicaPercent > 50) {
    return `${indicaPercent}% Indica · ${sativa}% Sativa`;
  }
  return `${sativa}% Sativa · ${indicaPercent}% Indica`;
}

function mapEnvironment(value: string | null): Structured['environment'] {
  if (value === 'indoor') return 'Indoor';
  if (value === 'outdoor') return 'Outdoor';
  if (value === 'greenhouse') return 'Greenhouse';
  return undefined;
}

function mapEase(value: string | null): Structured['ease'] {
  if (value === 'easy') return 'Easy';
  if (value === 'medium') return 'Medium';
  if (value === 'hard') return 'Hard';
  return undefined;
}

function mapOdor(value: string | null): Structured['odor'] {
  if (value === 'low') return 'Weak';
  if (value === 'medium') return 'Medium';
  if (value === 'high') return 'Strong';
  return undefined;
}

function odorToDb(value: Structured['odor']): string | null {
  if (value === 'Weak') return 'low';
  if (value === 'Medium') return 'medium';
  if (value === 'Strong') return 'high';
  return null;
}

export interface ReviewDraftData {
  sativaPerceivedPct: number | null;
  likedTraits: string[];
}

export interface OwnReviewMediaData {
  id: string;
  type: 'photo' | 'video';
  url: string;
  caption: string | null;
  stage: string | null;
  durationSeconds: number | null;
}

export interface OwnReviewData {
  id: string;
  status: string;
  rating: number | null;
  body: string | null;
  sativaPerceivedPct: number | null;
  likedTraits: string[];
  rejectionReason: string | null;
  environment: string | null;
  growDifficulty: string | null;
  odorLevel: string | null;
  durationWeeks: number | null;
  yieldGPlant: number | null;
  matureHeightCm: number | null;
  media: OwnReviewMediaData[];
}

type MediaAttachment = {
  key: string;
  serverId: string | null;
  type: 'photo' | 'video';
  previewUrl: string;
  caption: string | null;
  objectUrl: string | null;
  status: 'uploading' | 'uploaded' | 'existing' | 'error';
  error: string | null;
};

interface Props {
  breederSlug: string;
  strainSlug: string;
  strainName: string;
  breederName: string;
  seedType: string | null;
  focusSection?: ReviewFocus;
  draft: ReviewDraftData | null;
  ownReview: OwnReviewData | null;
}

function DialogPromptText({ text }: { text: string }) {
  const [displayed, setDisplayed] = useState('');

  useEffect(() => {
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setDisplayed(text);
      return;
    }
    setDisplayed('');
    let idx = 0;
    const id = window.setInterval(() => {
      idx += 2;
      if (idx >= text.length) {
        setDisplayed(text);
        window.clearInterval(id);
      } else {
        setDisplayed(text.slice(0, idx));
      }
    }, 12);
    return () => window.clearInterval(id);
  }, [text]);

  return (
    <p className="min-h-[1.5em] text-sm font-medium leading-snug text-mist-50 sm:text-[15px]">
      {displayed}
    </p>
  );
}

function StarIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9L12 2.5Z" />
    </svg>
  );
}

function CheckIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="m5 12.5 4.2 4.2L19 7" />
    </svg>
  );
}

function XIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

function ArrowLeftIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}

function ShieldCheckIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 3 5 5.8v5.7c0 4.2 2.7 7.7 7 9.5 4.3-1.8 7-5.3 7-9.5V5.8L12 3Z" />
      <path d="m8.8 12.2 2.2 2.2 4.2-4.4" />
    </svg>
  );
}

function CheckCircleIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="9" />
      <path d="m8.2 12.3 2.5 2.5 5-5.2" />
    </svg>
  );
}

function CameraIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 8.5h2.2l1.3-2h9l1.3 2H20a1 1 0 0 1 1 1v8.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13.5" r="3.2" />
    </svg>
  );
}

function FilmIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <path d="M8 5v14M16 5v14M3.5 10h4.5M16 10h4.5M3.5 14h4.5M16 14h4.5" />
    </svg>
  );
}

const flavorOptions = FINDER_OPTIONS.flavor.values;
const effectOptions = FINDER_OPTIONS.effects.values;

export function ReviewComposer({
  breederSlug,
  strainSlug,
  strainName,
  breederName,
  seedType,
  focusSection,
  draft,
  ownReview,
}: Props) {
  const isAutoflower = seedType === 'Autoflower';
  const backHref = strainPath(breederSlug, strainSlug);

  const [state, formAction, pending] = useActionState(
    submitReviewAction,
    initial
  );

  const [rating, setRating] = useState<number>(ownReview?.rating ?? 0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [reviewText, setReviewText] = useState<string>(ownReview?.body ?? '');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [media, setMedia] = useState<MediaAttachment[]>(() =>
    (ownReview?.media ?? []).map((item) => ({
      key: `existing-${item.id}`,
      serverId: item.id,
      type: item.type,
      previewUrl: item.url,
      caption: item.caption,
      objectUrl: null,
      status: 'existing',
      error: null,
    }))
  );
  const [mediaError, setMediaError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaSectionRef = useRef<HTMLDivElement>(null);

  const initialStructured = (): Structured => {
    const result: Structured = {};
    const traits = ownReview?.likedTraits ?? draft?.likedTraits ?? [];
    const flavors = traits
      .filter((key) => key.startsWith('flavor:'))
      .map((key) => key.slice('flavor:'.length));
    const effects = traits
      .filter((key) => key.startsWith('effect:'))
      .map((key) => key.slice('effect:'.length));
    if (flavors.length > 0) result.flavors = flavors;
    if (effects.length > 0) result.effects = effects;

    const sativa = ownReview?.sativaPerceivedPct ?? draft?.sativaPerceivedPct;
    if (typeof sativa === 'number') {
      result.indicaPercent = 100 - sativa;
    }

    const environment = mapEnvironment(ownReview?.environment ?? null);
    const ease = mapEase(ownReview?.growDifficulty ?? null);
    const odor = mapOdor(ownReview?.odorLevel ?? null);
    if (environment) result.environment = environment;
    if (ease) result.ease = ease;
    if (odor) result.odor = odor;
    if (typeof ownReview?.durationWeeks === 'number') {
      result.durationWeeks = ownReview.durationWeeks;
    }
    if (typeof ownReview?.yieldGPlant === 'number') {
      result.yieldGPlant = ownReview.yieldGPlant;
    }
    if (typeof ownReview?.matureHeightCm === 'number') {
      result.heightCm = ownReview.matureHeightCm;
    }
    return result;
  };

  const [structured, setStructured] = useState<Structured>(initialStructured);
  const [dialogPhase, setDialogPhase] = useState<
    'intro' | 'active' | 'skipped' | 'done'
  >(
    focusSection === 'data'
      ? 'active'
      : Object.keys(initialStructured()).length > 0
        ? 'done'
        : 'intro'
  );
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [editingStep, setEditingStep] = useState<DialogStepKey | null>(null);
  const [didNotGrow, setDidNotGrow] = useState(false);
  const [skippedSteps, setSkippedSteps] = useState<DialogStepKey[]>([]);
  const [draftIndica, setDraftIndica] = useState<number>(
    initialStructured().indicaPercent ?? 100 - 50
  );
  const [draftDuration, setDraftDuration] = useState<string>(
    initialStructured().durationWeeks !== undefined
      ? String(initialStructured().durationWeeks)
      : ''
  );
  const [draftYield, setDraftYield] = useState<string>(
    initialStructured().yieldGPlant !== undefined
      ? String(initialStructured().yieldGPlant)
      : ''
  );
  const [draftHeight, setDraftHeight] = useState<string>(
    initialStructured().heightCm !== undefined
      ? String(initialStructured().heightCm)
      : ''
  );

  const topRef = useRef<HTMLDivElement>(null);
  const dataSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!focusSection) return;
    const node =
      focusSection === 'data'
        ? dataSectionRef.current
        : focusSection === 'media'
          ? mediaSectionRef.current
          : topRef.current;
    node?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [focusSection]);

  const activeStepKey: DialogStepKey | null = useMemo(() => {
    if (editingStep) return editingStep;
    if (dialogPhase !== 'active') return null;
    return DIALOG_STEPS[activeStepIdx] ?? null;
  }, [editingStep, dialogPhase, activeStepIdx]);

  const sharedMetricsCount = useMemo(() => {
    let count = 0;
    if (structured.flavors && structured.flavors.length > 0) count++;
    if (structured.effects && structured.effects.length > 0) count++;
    if (typeof structured.indicaPercent === 'number') count++;
    if (structured.environment) count++;
    if (structured.ease) count++;
    if (typeof structured.durationWeeks === 'number') count++;
    if (typeof structured.yieldGPlant === 'number') count++;
    if (typeof structured.heightCm === 'number') count++;
    if (structured.odor) count++;
    return count;
  }, [structured]);

  const summaryCards = useMemo(() => {
    const stepMeta: Record<
      DialogStepKey,
      { label: string; value: string | null }
    > = {
      flavors: {
        label: 'Most cherished flavors',
        value:
          structured.flavors && structured.flavors.length > 0
            ? structured.flavors.map(titleCase).join(', ')
            : null,
      },
      effects: {
        label: 'Most cherished effects',
        value:
          structured.effects && structured.effects.length > 0
            ? structured.effects.map(titleCase).join(', ')
            : null,
      },
      indicaPercent: {
        label: 'Sativa/Indica balance',
        value:
          typeof structured.indicaPercent === 'number'
            ? formatBalance(structured.indicaPercent)
            : null,
      },
      environment: {
        label: didNotGrow ? 'Cultivation data' : 'Cultivation setting',
        value: structured.environment ?? null,
      },
      ease: { label: 'Ease of growing', value: structured.ease ?? null },
      durationWeeks: {
        label: isAutoflower ? 'Seed-to-harvest time' : 'Flowering time',
        value:
          typeof structured.durationWeeks === 'number'
            ? `${structured.durationWeeks} weeks`
            : null,
      },
      yieldGPlant: {
        label: 'Yield per plant',
        value:
          typeof structured.yieldGPlant === 'number'
            ? `${structured.yieldGPlant} g/plant`
            : null,
      },
      heightCm: {
        label: 'Mature plant height',
        value:
          typeof structured.heightCm === 'number'
            ? `${structured.heightCm} cm`
            : null,
      },
      odor: {
        label: 'Odor in flower',
        value: structured.odor ?? null,
      },
    };

    const cards: Array<{
      key: DialogStepKey;
      stepNumber: number;
      label: string;
      value: string;
      skipped: boolean;
    }> = [];

    DIALOG_STEPS.forEach((key, idx) => {
      if (didNotGrow && GROW_ONLY_STEPS.includes(key)) return;
      const meta = stepMeta[key];
      if (meta.value !== null) {
        cards.push({
          key,
          stepNumber: idx + 1,
          label: meta.label,
          value: meta.value,
          skipped: false,
        });
      } else if (skippedSteps.includes(key)) {
        cards.push({
          key,
          stepNumber: idx + 1,
          label: meta.label,
          value: 'Skipped',
          skipped: true,
        });
      }
    });

    return cards;
  }, [structured, skippedSteps, didNotGrow, isAutoflower]);

  const markStepSkipped = (key: DialogStepKey) => {
    setSkippedSteps((prev) => (prev.includes(key) ? prev : [...prev, key]));
  };

  const unmarkStepSkipped = (key: DialogStepKey) => {
    setSkippedSteps((prev) => prev.filter((item) => item !== key));
  };

  const moveToNextStep = (currentDidNotGrow = didNotGrow) => {
    let nextIdx = activeStepIdx + 1;
    while (
      nextIdx < DIALOG_STEPS.length &&
      currentDidNotGrow &&
      GROW_ONLY_STEPS.includes(DIALOG_STEPS[nextIdx])
    ) {
      nextIdx += 1;
    }
    if (nextIdx >= DIALOG_STEPS.length) {
      setDialogPhase('done');
    } else {
      setActiveStepIdx(nextIdx);
    }
  };

  const skipStep = (key: DialogStepKey, skipGrowBlock = false) => {
    if (skipGrowBlock || key === 'environment') {
      setDidNotGrow(true);
      setStructured((prev) => {
        const next = { ...prev };
        delete next.environment;
        delete next.ease;
        delete next.durationWeeks;
        delete next.yieldGPlant;
        delete next.heightCm;
        delete next.odor;
        return next;
      });
      setSkippedSteps((prev) => {
        const cleaned = prev.filter((item) => !GROW_ONLY_STEPS.includes(item));
        return cleaned.includes('environment')
          ? cleaned
          : [...cleaned, 'environment'];
      });
      setEditingStep(null);
      setDialogPhase('done');
      return;
    }

    setStructured((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    markStepSkipped(key);

    if (editingStep) {
      setEditingStep(null);
      return;
    }
    moveToNextStep();
  };

  const completeStep = (key: DialogStepKey, hasValue: boolean) => {
    if (hasValue) unmarkStepSkipped(key);
    else markStepSkipped(key);

    if (key === 'environment' && hasValue) {
      setDidNotGrow(false);
      if (editingStep === 'environment') {
        setEditingStep(null);
        return;
      }
      moveToNextStep(false);
      return;
    }

    if (editingStep) {
      setEditingStep(null);
      return;
    }
    moveToNextStep();
  };

  const startEditingStep = (key: DialogStepKey) => {
    if (key === 'indicaPercent') {
      setDraftIndica(structured.indicaPercent ?? 50);
    } else if (key === 'durationWeeks') {
      setDraftDuration(
        structured.durationWeeks !== undefined
          ? String(structured.durationWeeks)
          : ''
      );
    } else if (key === 'yieldGPlant') {
      setDraftYield(
        structured.yieldGPlant !== undefined
          ? String(structured.yieldGPlant)
          : ''
      );
    } else if (key === 'heightCm') {
      setDraftHeight(
        structured.heightCm !== undefined ? String(structured.heightCm) : ''
      );
    }
    setEditingStep(key);
    if (dialogPhase === 'skipped' || dialogPhase === 'intro') {
      setDialogPhase('done');
    }
  };

  const clearStructuredKey = (key: DialogStepKey) => {
    if (key === 'environment') {
      skipStep('environment', true);
      return;
    }
    setStructured((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    markStepSkipped(key);
    if (editingStep === key) setEditingStep(null);
  };

  const toggleFlavor = (flavor: string) => {
    setStructured((prev) => {
      const current = prev.flavors ?? [];
      if (current.includes(flavor)) {
        const next = current.filter((item) => item !== flavor);
        return { ...prev, flavors: next.length > 0 ? next : undefined };
      }
      if (current.length >= 3) return prev;
      return { ...prev, flavors: [...current, flavor] };
    });
  };

  const toggleEffect = (effect: string) => {
    setStructured((prev) => {
      const current = prev.effects ?? [];
      if (current.includes(effect)) {
        const next = current.filter((item) => item !== effect);
        return { ...prev, effects: next.length > 0 ? next : undefined };
      }
      if (current.length >= 3) return prev;
      return { ...prev, effects: [...current, effect] };
    });
  };

  const uploadAttachment = async (
    key: string,
    file: File,
    objectUrl: string
  ) => {
    const body = new FormData();
    body.append('file', file);
    try {
      const response = await fetch('/api/reviews/media', {
        method: 'POST',
        body,
      });
      const payload = (await response.json().catch(() => null)) as
        | {
            id?: string;
            url?: string;
            caption?: string | null;
            type?: 'photo' | 'video';
            message?: string;
          }
        | null;
      if (!response.ok || !payload?.id || !payload?.url) {
        throw new Error(payload?.message ?? 'Upload failed. Please try again.');
      }
      URL.revokeObjectURL(objectUrl);
      setMedia((prev) =>
        prev.map((item) =>
          item.key === key
            ? {
                ...item,
                serverId: payload.id ?? null,
                type:
                  payload.type === 'video' || payload.type === 'photo'
                    ? payload.type
                    : item.type,
                previewUrl: payload.url ?? item.previewUrl,
                caption: payload.caption ?? item.caption,
                objectUrl: null,
                status: 'uploaded',
                error: null,
              }
            : item
        )
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Upload failed. Please try again.';
      setMedia((prev) =>
        prev.map((item) =>
          item.key === key
            ? { ...item, status: 'error', error: message }
            : item
        )
      );
      setMediaError(message);
    }
  };

  const handleFilesSelected = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;

    const remaining = Math.max(0, MEDIA_LIMITS.maxFiles - media.length);
    if (remaining === 0) {
      setMediaError(
        `You can attach up to ${MEDIA_LIMITS.maxFiles} media files.`
      );
      return;
    }

    const chosen = files.slice(0, remaining);
    setMediaError(
      files.length > remaining
        ? `Up to ${MEDIA_LIMITS.maxFiles} media files per review.`
        : null
    );

    const additions: MediaAttachment[] = chosen.map((file, index) => {
      const objectUrl = URL.createObjectURL(file);
      return {
        key: `upload-${Date.now()}-${index}-${Math.random().toString(36).slice(2)}`,
        serverId: null,
        type: file.type.startsWith('video/') ? 'video' : 'photo',
        previewUrl: objectUrl,
        caption: file.name.replace(/\.[^.]+$/, '') || null,
        objectUrl,
        status: 'uploading',
        error: null,
      };
    });

    setMedia((prev) =>
      [...prev, ...additions].slice(0, MEDIA_LIMITS.maxFiles)
    );
    additions.forEach((item, index) => {
      if (item.objectUrl) {
        void uploadAttachment(item.key, chosen[index], item.objectUrl);
      }
    });
  };

  const handleRemoveMedia = (target: MediaAttachment) => {
    setMedia((prev) => prev.filter((item) => item.key !== target.key));
    if (target.objectUrl) URL.revokeObjectURL(target.objectUrl);
    if (target.status === 'error') setMediaError(null);
    if (target.status === 'uploaded' && target.serverId) {
      void fetch(
        `/api/reviews/media?id=${encodeURIComponent(target.serverId)}`,
        { method: 'DELETE' }
      ).catch(() => {});
    }
  };

  const isUploadingMedia = media.some((item) => item.status === 'uploading');
  const readyMedia = media.filter(
    (item) =>
      item.serverId !== null &&
      (item.status === 'uploaded' || item.status === 'existing')
  );

  // Receipt after a successful submission.
  if (state.status === 'submitted') {
    return (
      <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5">
        <section className="flex flex-col gap-5 rounded-xl border border-white/[0.08] bg-ink-900 p-6 sm:p-7">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-leaf-400/25 bg-leaf-400/10 text-leaf-300">
              <CheckCircleIcon className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-semibold text-mist-50 sm:text-2xl">
                Thanks — your review is queued for moderation
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-mist-400">
                We received your feedback for{' '}
                <span className="font-medium text-mist-50">{strainName}</span>.
                Before publishing, our automated AI check and moderation review
                verify that entries are authentic and free of spam. Once
                approved, your review, media, and data will appear publicly and
                update the strain&apos;s charts.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 rounded-lg border border-white/[0.07] bg-ink-950 p-4 text-xs">
            <div>
              <span className="block text-mist-500">Rating</span>
              <span className="mt-0.5 inline-flex items-center gap-1 font-mono text-sm font-semibold tabular-nums text-leaf-300">
                <StarIcon className="h-3.5 w-3.5 text-amber-400" />
                {rating.toFixed(1)}/5
              </span>
            </div>
            <div>
              <span className="block text-mist-500">Data points</span>
              <span className="mt-0.5 block font-mono text-sm font-semibold tabular-nums text-mist-50">
                {sharedMetricsCount} / 9
              </span>
            </div>
            <div>
              <span className="block text-mist-500">Media</span>
              <span className="mt-0.5 block font-mono text-sm font-semibold tabular-nums text-mist-50">
                {readyMedia.length}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs text-mist-500">
              You can see your pending submission on the strain page.
            </span>
            <Link
              href={backHref}
              className="inline-flex min-h-[42px] items-center justify-center whitespace-nowrap rounded-lg bg-leaf-400 px-5 text-xs font-semibold text-ink-950 transition-colors hover:bg-leaf-300"
            >
              Return to {strainName}
            </Link>
          </div>
        </section>
      </div>
    );
  }

  // A review that is already pending or published cannot be submitted twice.
  if (
    ownReview &&
    ownReview.status !== 'rejected' &&
    state.status !== 'rejected'
  ) {
    return (
      <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5">
        <Link
          href={backHref}
          className="inline-flex w-fit items-center gap-1.5 rounded text-xs font-medium text-mist-500 transition-colors hover:text-mist-50"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          <span>Back to {strainName}</span>
        </Link>
        <section className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-ink-900 p-6">
          <h1 className="font-display text-xl font-semibold text-mist-50">
            {ownReview.status === 'approved'
              ? 'Your review is published'
              : 'Your review is awaiting approval'}
          </h1>
          <p className="text-sm leading-relaxed text-mist-400">
            {ownReview.status === 'approved'
              ? `Your review of ${strainName} is live on its profile.`
              : `Your review of ${strainName} is queued for moderation. You can track it on your account page.`}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link
              href={backHref}
              className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-leaf-400 px-4 text-xs font-semibold text-ink-950 transition-colors hover:bg-leaf-300"
            >
              Return to {strainName}
            </Link>
            <Link
              href="/account"
              className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-white/10 px-4 text-xs font-medium text-mist-300 transition-colors hover:text-mist-50"
            >
              View account
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const displayedRating = hoverRating || rating;

  return (
    <form action={formAction} className="mx-auto flex w-full max-w-[740px] flex-col gap-6">
      <input type="hidden" name="breederSlug" value={breederSlug} />
      <input type="hidden" name="strainSlug" value={strainSlug} />
      <input type="hidden" name="rating" value={rating} />
      {typeof structured.indicaPercent === 'number' && (
        <input
          type="hidden"
          name="sativaPerceivedPct"
          value={100 - structured.indicaPercent}
        />
      )}
      {structured.flavors?.map((flavor) => (
        <input key={flavor} type="hidden" name="flavor" value={flavor} />
      ))}
      {structured.effects?.map((effect) => (
        <input key={effect} type="hidden" name="effect" value={effect} />
      ))}
      {structured.environment && (
        <input
          type="hidden"
          name="environment"
          value={structured.environment}
        />
      )}
      {structured.ease && (
        <input type="hidden" name="growDifficulty" value={structured.ease} />
      )}
      {typeof structured.durationWeeks === 'number' && (
        <input
          type="hidden"
          name="durationWeeks"
          value={structured.durationWeeks}
        />
      )}
      {typeof structured.yieldGPlant === 'number' && (
        <input
          type="hidden"
          name="yieldGPlant"
          value={structured.yieldGPlant}
        />
      )}
      {typeof structured.heightCm === 'number' && (
        <input
          type="hidden"
          name="matureHeightCm"
          value={structured.heightCm}
        />
      )}
      {structured.odor && (
        <input
          type="hidden"
          name="odorLevel"
          value={odorToDb(structured.odor) ?? ''}
        />
      )}
      {readyMedia.map((item) =>
        item.serverId ? (
          <input
            key={item.key}
            type="hidden"
            name="mediaId"
            value={item.serverId}
          />
        ) : null
      )}

      <div ref={topRef} className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 rounded text-xs font-medium text-mist-500 transition-colors hover:text-mist-50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-leaf-400"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          <span>Back to {strainName}</span>
        </Link>
        <span className="text-xs text-mist-500">Verified member</span>
      </div>

      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-mist-50 sm:text-3xl">
          Review {strainName}
        </h1>
        <p className="mt-1 text-xs text-mist-500 sm:text-sm">
          {breederName}
          {seedType && (
            <>
              <span aria-hidden="true"> · </span>
              <span>{seedType}</span>
            </>
          )}
          <span aria-hidden="true"> · </span>
          <span>Share real smoke and cultivation notes</span>
        </p>
      </div>

      {ownReview?.status === 'rejected' && (
        <div className="rounded-xl border border-amber-300/30 bg-amber-300/5 p-4 text-sm text-amber-200">
          <p className="font-medium">This review was not accepted.</p>
          {ownReview.rejectionReason && (
            <p className="mt-1 text-amber-200/80">{ownReview.rejectionReason}</p>
          )}
          <p className="mt-2 text-xs text-amber-200/70">
            Your text is below — edit it and submit again.
          </p>
        </div>
      )}

      {/* Card 1: always-visible core fields */}
      <section className="flex flex-col gap-6 rounded-xl border border-white/[0.08] bg-ink-900 p-5 sm:p-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold text-mist-50">
              Overall rating
            </span>
            <span className="text-xs text-mist-500">
              {displayedRating > 0 ? (
                <span className="font-medium text-leaf-300">
                  {displayedRating}/5 · {STAR_LABELS[displayedRating]}
                </span>
              ) : (
                'Required'
              )}
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="Star rating"
            className="flex items-center gap-1.5"
            onMouseLeave={() => setHoverRating(0)}
          >
            {[1, 2, 3, 4, 5].map((star) => {
              const active = star <= displayedRating;
              return (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={rating === star}
                  aria-label={`${star} ${star === 1 ? 'star' : 'stars'} — ${STAR_LABELS[star]}`}
                  onMouseEnter={() => setHoverRating(star)}
                  onClick={() => {
                    setRating(star);
                    setSubmitError(null);
                  }}
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/[0.08] bg-ink-950 transition-colors hover:border-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400"
                >
                  <StarIcon
                    className={`h-5 w-5 transition-colors ${
                      active ? 'text-amber-400' : 'text-mist-600'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        <div
          ref={mediaSectionRef}
          className="flex flex-col gap-3 border-t border-white/[0.07] pt-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="block text-sm font-semibold text-mist-50">
                Photos &amp; video
              </span>
              <span className="text-xs text-mist-500">
                Optional · Up to {MEDIA_LIMITS.maxFiles} media files
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.jpg,.jpeg,.png,.webp,.mp4,.webm,.mov"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={media.length >= MEDIA_LIMITS.maxFiles}
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/12 bg-ink-800 px-3.5 py-2 text-xs font-medium text-mist-100 transition-colors hover:bg-ink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400 disabled:opacity-45"
              >
                <CameraIcon className="h-3.5 w-3.5 text-leaf-300" />
                <span>Add media</span>
              </button>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-mist-600">
            JPG, PNG or WebP up to 10 MB · MP4, WebM or MOV up to 40 MB. Photos
            and videos are stripped of location and camera metadata before
            storage.
          </p>

          {mediaError && (
            <p role="alert" className="text-xs text-rose-300">
              {mediaError}
            </p>
          )}

          {media.length > 0 && (
            <div className="flex flex-wrap gap-2.5">
              {media.map((item) => (
                <div
                  key={item.key}
                  title={item.error ?? item.caption ?? undefined}
                  className={`relative h-[84px] w-28 overflow-hidden rounded-lg border bg-ink-950 ${
                    item.status === 'error'
                      ? 'border-rose-400/50'
                      : 'border-white/12'
                  }`}
                >
                  {item.type === 'video' ? (
                    <video
                      src={item.previewUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <img
                      src={item.previewUrl}
                      alt={item.caption ?? 'Attached photo'}
                      className="h-full w-full object-cover"
                    />
                  )}

                  {item.type === 'video' && item.status !== 'error' && (
                    <span className="absolute bottom-1 left-1 inline-flex items-center gap-0.5 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] text-mist-50">
                      <FilmIcon className="h-2.5 w-2.5" />
                      Video
                    </span>
                  )}

                  {item.status === 'uploading' && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/65 text-[10px] text-mist-100">
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 animate-spin rounded-full border-2 border-white/25 border-t-leaf-300"
                      />
                      <span>Uploading…</span>
                    </div>
                  )}

                  {item.status === 'error' && (
                    <div className="absolute inset-0 flex items-center justify-center bg-rose-950/75 px-1 text-center text-[10px] font-medium text-rose-200">
                      Upload failed
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => handleRemoveMedia(item)}
                    aria-label={`Remove ${item.caption ?? item.type}`}
                    className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-mist-50 transition-colors hover:bg-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400"
                  >
                    <XIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-white/[0.07] pt-5">
          <div className="flex items-baseline justify-between gap-2">
            <label
              htmlFor="strain-review-text"
              className="text-sm font-semibold text-mist-50"
            >
              Your review
            </label>
            <span className="font-mono text-xs tabular-nums text-mist-600">
              {reviewText.trim().length} chars
            </span>
          </div>

          <textarea
            id="strain-review-text"
            name="body"
            rows={5}
            value={reviewText}
            onChange={(event) => setReviewText(event.target.value)}
            placeholder={`Share your experience with ${strainName}. Notes on effects, aroma, potency, best consumption time, and grow patterns help other users most...`}
            className="w-full resize-y rounded-lg border border-white/[0.12] bg-ink-950 px-3.5 py-3 text-sm leading-relaxed text-mist-100 placeholder:text-mist-600 focus:border-leaf-400/80 focus:outline-none focus:ring-1 focus:ring-leaf-400/50"
          />
        </div>
      </section>

      {/* Card 2: conversational structured data dialog */}
      <section
        ref={dataSectionRef}
        aria-label="Structured smoke and grow data dialog"
        className="overflow-hidden rounded-xl border border-white/[0.08] bg-ink-900"
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-mist-50 sm:text-lg">
              Smoke &amp; Cultivation Data
            </h2>
            <p className="mt-0.5 text-xs text-mist-500">Optional</p>
          </div>
          <span className="shrink-0 font-mono text-xs tabular-nums text-mist-500">
            {sharedMetricsCount} / 9 shared
          </span>
        </div>

        <div className="flex flex-col gap-4 p-5">
          {summaryCards.length > 0 && (
            <ul className="grid grid-cols-1 gap-2 border-b border-white/[0.06] pb-4 sm:grid-cols-2 md:grid-cols-3">
              {summaryCards.map((card) => {
                const isEditingThis = editingStep === card.key;
                return (
                  <li key={card.key} className="min-w-0">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => startEditingStep(card.key)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          startEditingStep(card.key);
                        }
                      }}
                      aria-label={`${card.stepNumber}. ${card.label}: ${card.value}. Click to ${
                        card.skipped ? 'answer' : 'edit'
                      }`}
                      className={`group flex h-full cursor-pointer flex-col justify-between gap-0.5 rounded-lg border px-3 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400 ${
                        isEditingThis
                          ? 'border-leaf-400/55 bg-leaf-400/[0.08]'
                          : card.skipped
                            ? 'border-white/[0.06] bg-ink-950 hover:border-white/20'
                            : 'border-white/[0.07] bg-ink-800/75 hover:border-white/20'
                      }`}
                    >
                      <div className="flex min-w-0 items-center justify-between gap-1.5">
                        <div className="flex min-w-0 items-baseline gap-1.5">
                          <span className="shrink-0 font-mono text-[11px] tabular-nums text-mist-600">
                            {card.stepNumber}.
                          </span>
                          <span
                            className={`truncate text-xs font-medium ${
                              card.skipped
                                ? 'text-mist-400 group-hover:text-mist-50'
                                : 'text-mist-300'
                            }`}
                          >
                            {card.label}
                          </span>
                        </div>
                        {!card.skipped && (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              clearStructuredKey(card.key);
                            }}
                            aria-label={`Clear ${card.label}`}
                            className="shrink-0 rounded p-0.5 text-mist-600 transition-colors hover:text-rose-300 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-leaf-400"
                          >
                            <XIcon className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      <span
                        className={`truncate pl-[18px] text-xs ${
                          card.skipped
                            ? 'text-mist-600 group-hover:text-mist-400'
                            : 'font-medium text-leaf-300'
                        }`}
                      >
                        {card.value}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {dialogPhase === 'intro' && !editingStep && (
            <div className="flex flex-col gap-3.5">
              <DialogPromptText
                text={`Are you ready to share flavor, effect, and grow data for ${strainName}, or would you rather skip this for now?`}
              />
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setDialogPhase('active')}
                  className="min-h-[38px] whitespace-nowrap rounded-lg bg-leaf-400 px-4 py-2 text-xs font-semibold text-ink-950 transition-colors hover:bg-leaf-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-300"
                >
                  Yes, share data
                </button>
                <button
                  type="button"
                  onClick={() => setDialogPhase('skipped')}
                  className="min-h-[38px] whitespace-nowrap rounded-lg border border-white/10 bg-ink-800 px-4 py-2 text-xs font-medium text-mist-300 transition-colors hover:bg-ink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400"
                >
                  Skip for now
                </button>
              </div>
            </div>
          )}

          {dialogPhase === 'skipped' && !editingStep && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-mist-500">
              <span>
                You have skipped this, but your rating and review are still
                ready to submit.
              </span>
              <button
                type="button"
                onClick={() => setDialogPhase('active')}
                className="font-medium whitespace-nowrap text-leaf-300 transition-colors hover:text-leaf-200"
              >
                Add data
              </button>
            </div>
          )}

          {activeStepKey === 'flavors' && (
            <div className="flex flex-col gap-3.5">
              <DialogPromptText
                text={`Which flavors (up to 3) made ${strainName} smoke stand out?`}
              />
              <div className="flex flex-wrap gap-2">
                {flavorOptions.map((option) => {
                  const flavor = option.value as FlavorValue;
                  const selected = structured.flavors?.includes(flavor) ?? false;
                  const atMax =
                    (structured.flavors?.length ?? 0) >= 3 && !selected;
                  return (
                    <button
                      key={flavor}
                      type="button"
                      disabled={atMax}
                      onClick={() => toggleFlavor(flavor)}
                      className={`inline-flex min-h-[34px] items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400 ${
                        selected
                          ? 'border-leaf-400 bg-leaf-400/20 text-leaf-200'
                          : atMax
                            ? 'cursor-not-allowed border-white/[0.06] bg-ink-850 text-mist-600'
                            : 'border-white/10 bg-ink-800 text-mist-300 hover:border-white/25'
                      }`}
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{
                          backgroundColor:
                            FLAVOR_SWATCHES[flavor] ?? option.color,
                        }}
                      />
                      <span>{option.label}</span>
                      {selected && <CheckIcon className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="font-mono text-xs tabular-nums text-mist-500">
                  {structured.flavors?.length ?? 0} / 3 selected
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => skipStep('flavors')}
                    className="px-3.5 py-2 text-xs font-medium text-mist-500 transition-colors hover:text-mist-50"
                  >
                    Skip
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      completeStep('flavors', (structured.flavors?.length ?? 0) > 0)
                    }
                    className="rounded-lg bg-leaf-400 px-4 py-2 text-xs font-semibold text-ink-950 transition-colors hover:bg-leaf-300"
                  >
                    {editingStep ? 'Save' : 'Continue'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeStepKey === 'effects' && (
            <div className="flex flex-col gap-3.5">
              <DialogPromptText text="Which effects (up to 3) stood out most during your experience?" />
              <div className="flex flex-wrap gap-2">
                {effectOptions.map((option) => {
                  const effect = option.value as EffectValue;
                  const selected = structured.effects?.includes(effect) ?? false;
                  const atMax =
                    (structured.effects?.length ?? 0) >= 3 && !selected;
                  return (
                    <button
                      key={effect}
                      type="button"
                      disabled={atMax}
                      onClick={() => toggleEffect(effect)}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400 ${
                        selected
                          ? 'border-leaf-400 bg-leaf-400/20 text-leaf-200'
                          : atMax
                            ? 'cursor-not-allowed border-white/[0.06] bg-ink-850 text-mist-600'
                            : 'border-white/10 bg-ink-800 text-mist-300 hover:border-white/25'
                      }`}
                    >
                      <span>{option.label}</span>
                      {selected && <CheckIcon className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="font-mono text-xs tabular-nums text-mist-500">
                  {structured.effects?.length ?? 0} / 3 selected
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => skipStep('effects')}
                    className="px-3.5 py-2 text-xs font-medium text-mist-500 transition-colors hover:text-mist-50"
                  >
                    Skip
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      completeStep('effects', (structured.effects?.length ?? 0) > 0)
                    }
                    className="rounded-lg bg-leaf-400 px-4 py-2 text-xs font-semibold text-ink-950 transition-colors hover:bg-leaf-300"
                  >
                    {editingStep ? 'Save' : 'Continue'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeStepKey === 'indicaPercent' && (
            <div className="flex flex-col gap-4">
              <DialogPromptText text="How did the Sativa / Indica effects balance feel to you?" />
              <div className="flex flex-col gap-3.5 rounded-lg border border-white/[0.08] bg-ink-950 p-4">
                <div className="text-center font-mono text-sm font-semibold tabular-nums text-leaf-300">
                  {formatBalance(draftIndica)}
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={draftIndica}
                  onChange={(event) => setDraftIndica(Number(event.target.value))}
                  aria-label="Perceived Sativa to Indica balance"
                  className="w-full accent-amber-400"
                />
                <div className="flex items-center justify-between text-xs font-medium text-mist-500">
                  <span>Sativa</span>
                  <span>Balanced</span>
                  <span>Indica</span>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => skipStep('indicaPercent')}
                  className="px-3.5 py-2 text-xs font-medium text-mist-500 transition-colors hover:text-mist-50"
                >
                  Skip
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStructured((prev) => ({
                      ...prev,
                      indicaPercent: draftIndica,
                    }));
                    completeStep('indicaPercent', true);
                  }}
                  className="rounded-lg bg-leaf-400 px-4 py-2 text-xs font-semibold text-ink-950 transition-colors hover:bg-leaf-300"
                >
                  {editingStep ? 'Save' : 'Continue'}
                </button>
              </div>
            </div>
          )}

          {activeStepKey === 'environment' && (
            <div className="flex flex-col gap-3.5">
              <DialogPromptText
                text={`Did you cultivate ${strainName} yourself? Choose your setup or skip the grow questions.`}
              />
              <div className="flex flex-wrap gap-2">
                {(['Indoor', 'Outdoor', 'Greenhouse'] as const).map((env) => (
                  <button
                    key={env}
                    type="button"
                    onClick={() => {
                      setStructured((prev) => ({ ...prev, environment: env }));
                      completeStep('environment', true);
                    }}
                    className={`min-h-[36px] whitespace-nowrap rounded-full border px-4 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400 ${
                      structured.environment === env
                        ? 'border-leaf-400 bg-leaf-400/20 text-leaf-200'
                        : 'border-white/10 bg-ink-800 text-mist-100 hover:border-white/25'
                    }`}
                  >
                    {env}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-end pt-1">
                <button
                  type="button"
                  onClick={() => skipStep('environment', true)}
                  className="px-3 py-1.5 text-xs font-medium text-mist-500 transition-colors hover:text-mist-50"
                >
                  Skip grow questions (I only smoked it)
                </button>
              </div>
            </div>
          )}

          {activeStepKey === 'ease' && (
            <div className="flex flex-col gap-3.5">
              <DialogPromptText
                text={`How easy was ${strainName} to grow from your experience?`}
              />
              <div className="flex flex-wrap gap-2">
                {(['Easy', 'Medium', 'Hard'] as const).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => {
                      setStructured((prev) => ({ ...prev, ease: level }));
                      completeStep('ease', true);
                    }}
                    className={`min-h-[36px] whitespace-nowrap rounded-full border px-4 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400 ${
                      structured.ease === level
                        ? 'border-leaf-400 bg-leaf-400/20 text-leaf-200'
                        : 'border-white/10 bg-ink-800 text-mist-100 hover:border-white/25'
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => skipStep('ease')}
                  className="px-3 py-1.5 text-xs font-medium text-mist-500 transition-colors hover:text-mist-50"
                >
                  Skip
                </button>
              </div>
            </div>
          )}

          {activeStepKey === 'durationWeeks' && (
            <div className="flex flex-col gap-3.5">
              <DialogPromptText
                text={
                  isAutoflower
                    ? 'How many weeks did it take from seed to harvest?'
                    : 'How many weeks was the flowering period?'
                }
              />
              <div className="flex flex-wrap gap-2">
                {(isAutoflower
                  ? [8, 9, 10, 11, 12, 13, 14]
                  : [7, 8, 9, 10, 11, 12]
                ).map((weeks) => (
                  <button
                    key={weeks}
                    type="button"
                    onClick={() => {
                      setDraftDuration(String(weeks));
                      setStructured((prev) => ({
                        ...prev,
                        durationWeeks: weeks,
                      }));
                      completeStep('durationWeeks', true);
                    }}
                    className={`min-h-[36px] whitespace-nowrap rounded-full border px-3.5 py-2 font-mono text-xs tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400 ${
                      structured.durationWeeks === weeks
                        ? 'border-leaf-400 bg-leaf-400/20 text-leaf-200'
                        : 'border-white/10 bg-ink-800 text-mist-100 hover:border-white/25'
                    }`}
                  >
                    {weeks} wks
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="number"
                  min={5}
                  max={24}
                  step={0.5}
                  value={draftDuration}
                  onChange={(event) => setDraftDuration(event.target.value)}
                  placeholder="Or enter exact weeks"
                  className="h-10 w-44 rounded-lg border border-white/[0.12] bg-ink-950 px-3 font-mono text-xs tabular-nums text-mist-50 placeholder:text-mist-600 focus:border-leaf-400/80 focus:outline-none"
                />
                <div className="flex-1" />
                <button
                  type="button"
                  onClick={() => skipStep('durationWeeks')}
                  className="px-3 py-2 text-xs font-medium text-mist-500 hover:text-mist-50"
                >
                  Skip
                </button>
                <button
                  type="button"
                  disabled={!draftDuration || Number(draftDuration) <= 0}
                  onClick={() => {
                    const num = Number(draftDuration);
                    if (num > 0) {
                      setStructured((prev) => ({
                        ...prev,
                        durationWeeks: num,
                      }));
                      completeStep('durationWeeks', true);
                    }
                  }}
                  className="rounded-lg bg-leaf-400 px-4 py-2 text-xs font-semibold text-ink-950 transition-colors hover:bg-leaf-300 disabled:opacity-40"
                >
                  {editingStep ? 'Save' : 'Continue'}
                </button>
              </div>
            </div>
          )}

          {activeStepKey === 'yieldGPlant' && (
            <div className="flex flex-col gap-3.5">
              <DialogPromptText text="Roughly what dry yield per plant did you harvest (in grams)?" />
              <div className="flex flex-wrap gap-2">
                {[40, 60, 80, 100, 140, 200].map((grams) => (
                  <button
                    key={grams}
                    type="button"
                    onClick={() => {
                      setDraftYield(String(grams));
                      setStructured((prev) => ({ ...prev, yieldGPlant: grams }));
                      completeStep('yieldGPlant', true);
                    }}
                    className={`min-h-[36px] whitespace-nowrap rounded-full border px-3.5 py-2 font-mono text-xs tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400 ${
                      structured.yieldGPlant === grams
                        ? 'border-leaf-400 bg-leaf-400/20 text-leaf-200'
                        : 'border-white/10 bg-ink-800 text-mist-100 hover:border-white/25'
                    }`}
                  >
                    {grams} g
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="number"
                  min={5}
                  max={2500}
                  step={1}
                  value={draftYield}
                  onChange={(event) => setDraftYield(event.target.value)}
                  placeholder="Exact g/plant"
                  className="h-10 w-44 rounded-lg border border-white/[0.12] bg-ink-950 px-3 font-mono text-xs tabular-nums text-mist-50 placeholder:text-mist-600 focus:border-leaf-400/80 focus:outline-none"
                />
                <div className="flex-1" />
                <button
                  type="button"
                  onClick={() => skipStep('yieldGPlant')}
                  className="px-3 py-2 text-xs font-medium text-mist-500 hover:text-mist-50"
                >
                  Skip
                </button>
                <button
                  type="button"
                  disabled={!draftYield || Number(draftYield) <= 0}
                  onClick={() => {
                    const num = Number(draftYield);
                    if (num > 0) {
                      setStructured((prev) => ({ ...prev, yieldGPlant: num }));
                      completeStep('yieldGPlant', true);
                    }
                  }}
                  className="rounded-lg bg-leaf-400 px-4 py-2 text-xs font-semibold text-ink-950 transition-colors hover:bg-leaf-300 disabled:opacity-40"
                >
                  {editingStep ? 'Save' : 'Continue'}
                </button>
              </div>
            </div>
          )}

          {activeStepKey === 'heightCm' && (
            <div className="flex flex-col gap-3.5">
              <DialogPromptText text="How tall did the mature plant finish (in centimeters)?" />
              <div className="flex flex-wrap gap-2">
                {[55, 70, 85, 100, 120, 150].map((cm) => (
                  <button
                    key={cm}
                    type="button"
                    onClick={() => {
                      setDraftHeight(String(cm));
                      setStructured((prev) => ({ ...prev, heightCm: cm }));
                      completeStep('heightCm', true);
                    }}
                    className={`min-h-[36px] whitespace-nowrap rounded-full border px-3.5 py-2 font-mono text-xs tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400 ${
                      structured.heightCm === cm
                        ? 'border-leaf-400 bg-leaf-400/20 text-leaf-200'
                        : 'border-white/10 bg-ink-800 text-mist-100 hover:border-white/25'
                    }`}
                  >
                    {cm} cm
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="number"
                  min={20}
                  max={350}
                  step={1}
                  value={draftHeight}
                  onChange={(event) => setDraftHeight(event.target.value)}
                  placeholder="Exact height (cm)"
                  className="h-10 w-44 rounded-lg border border-white/[0.12] bg-ink-950 px-3 font-mono text-xs tabular-nums text-mist-50 placeholder:text-mist-600 focus:border-leaf-400/80 focus:outline-none"
                />
                <div className="flex-1" />
                <button
                  type="button"
                  onClick={() => skipStep('heightCm')}
                  className="px-3 py-2 text-xs font-medium text-mist-500 hover:text-mist-50"
                >
                  Skip
                </button>
                <button
                  type="button"
                  disabled={!draftHeight || Number(draftHeight) <= 0}
                  onClick={() => {
                    const num = Number(draftHeight);
                    if (num > 0) {
                      setStructured((prev) => ({ ...prev, heightCm: num }));
                      completeStep('heightCm', true);
                    }
                  }}
                  className="rounded-lg bg-leaf-400 px-4 py-2 text-xs font-semibold text-ink-950 transition-colors hover:bg-leaf-300 disabled:opacity-40"
                >
                  {editingStep ? 'Save' : 'Continue'}
                </button>
              </div>
            </div>
          )}

          {activeStepKey === 'odor' && (
            <div className="flex flex-col gap-3.5">
              <DialogPromptText text="How strong was the odor compared to other strains?" />
              <div className="flex flex-wrap gap-2">
                {(['Weak', 'Medium', 'Strong'] as const).map((odor) => (
                  <button
                    key={odor}
                    type="button"
                    onClick={() => {
                      setStructured((prev) => ({ ...prev, odor }));
                      completeStep('odor', true);
                    }}
                    className={`min-h-[36px] whitespace-nowrap rounded-full border px-4 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400 ${
                      structured.odor === odor
                        ? 'border-leaf-400 bg-leaf-400/20 text-leaf-200'
                        : 'border-white/10 bg-ink-800 text-mist-100 hover:border-white/25'
                    }`}
                  >
                    {odor}
                  </button>
                ))}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => skipStep('odor')}
                  className="px-3 py-1.5 text-xs font-medium text-mist-500 transition-colors hover:text-mist-50"
                >
                  Skip
                </button>
              </div>
            </div>
          )}

          {dialogPhase === 'done' && !editingStep && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-mist-500">
              <span>
                {sharedMetricsCount > 0
                  ? 'All set. Click any card above to edit or fill data.'
                  : 'Click any card above to add data, or submit your rating and review as is.'}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Moderation notice and submit bar */}
      <section className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-ink-900 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-leaf-300" />
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-mist-50">
              Reviewed before being published
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-mist-500">
              Every submission—text, media, and strain data—goes through
              automated AI quality checks and moderation before going live.
              Approved reviews appear on {strainName}&apos;s profile and update
              community averages.
            </p>
          </div>
        </div>

        {(submitError || (state.status === 'error' && state.message)) && (
          <p role="alert" className="text-xs text-rose-300">
            {submitError ?? state.message}
          </p>
        )}

        {state.status === 'rejected' && state.message && (
          <p role="alert" className="text-xs text-amber-300">
            {state.message}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-2">
          <Link
            href={backHref}
            className="inline-flex min-h-[42px] items-center justify-center rounded-lg px-4 text-xs font-medium text-mist-500 transition-colors hover:text-mist-50"
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={pending || isUploadingMedia}
            className={`inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-lg px-5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-300 disabled:opacity-60 sm:text-sm ${
              rating > 0
                ? 'bg-leaf-400 text-ink-950 hover:bg-leaf-300'
                : 'bg-ink-800 text-mist-600 hover:text-mist-400'
            }`}
          >
            {pending
              ? 'Submitting…'
              : isUploadingMedia
                ? 'Uploading media…'
                : 'Submit for review'}
          </button>
        </div>
      </section>
    </form>
  );
}
