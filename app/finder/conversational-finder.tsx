'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  FINDER_OPTIONS,
  TRAIT_ORDER,
  isSeedTypeTrait,
  seedTypeScopeChoices,
  questionFor,
  type DurationScope,
} from '@/lib/finder/options';
import { seedTypeFilter, seedTypeScopeLabel } from '@/lib/finder/seed-type';
import { balanceLabel } from './charts/balance-spectrum';
import { BalanceSlider } from './charts/balance-slider';
import type { Criterion, TraitType } from '@/lib/finder/scoring';
import type {
  FinderMatchRow,
  FinderMatchesResponse,
  FinderStrainSummary,
} from '@/lib/finder/types';
import { strainPath } from '@/lib/strain-url';
import { MatchResultsPanel } from './match-results-panel';
import { FlavorIcon } from './flavor-icons';
import { EffectIcon } from './effect-icons';
import {
  AutoflowerViewIcon,
  BalanceViewIcon,
  PhotoperiodViewIcon,
} from './chart-icons';

/**
 * The conversational strain finder.
 *
 * The catalog is never shipped to the client. Suggestions come from
 * `/api/finder/strains` as the user types, and matches come from
 * `/api/finder/matches` whenever the criteria or reference change. That keeps
 * the client light as the catalog grows and lets scoring move to SQL later
 * without changing this component's contract.
 *
 * A run can name a reference strain, which makes the selected traits *also* an
 * opinion draft about that strain. That is why `reference` is sent with every
 * apply: the server decides whether the run is a filter or a prefill.
 *
 * The URL stays in sync via replaceState so a result set remains shareable, but
 * it is a mirror of local state rather than the source of truth.
 */

interface Props {
  initialCriteria: Criterion[];
  initialReferenceId: string | null;
  initialReference: FinderStrainSummary | null;
  initialMatches: FinderMatchesResponse;
}

interface ReferenceChoice {
  id: string;
  breederSlug: string;
  slug: string;
  name: string;
  breeder: string;
  breederCode: string;
  seedType: string | null;
}

/**
 * A pill in flight from the options list to its slot in the answer summary.
 *
 * Coordinates are relative to the finder card, so the overlay can be a plain
 * absolutely-positioned layer inside it.
 */
interface FlyingPill {
  id: number;
  traitType: TraitType;
  value: string;
  label: string;
  color?: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

/** A click captured before the summary row re-renders; target measured after. */
interface PendingFlight {
  id: number;
  traitType: TraitType;
  value: string;
  label: string;
  fromX: number;
  fromY: number;
  width: number;
  height: number;
  hadValues: boolean;
  color?: string;
}

/** Gap between the search field and its suggestion list. */
const ANCHOR_GAP = 6;
/** Breathing room kept between the list and the viewport edge. */
const VIEWPORT_MARGIN = 12;
const MIN_LIST_HEIGHT = 140;
const MAX_LIST_HEIGHT = 256;

/** Fire-and-forget report so the server can diff and record events. */
function reportApply(
  criteria: Criterion[],
  referenceStrainId: string | null
) {
  void fetch('/api/finder', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      type: 'finder_apply',
      applyId: crypto.randomUUID(),
      referenceStrainId,
      criteria,
    }),
    keepalive: true,
  }).catch(() => {});
}

function syncUrl(criteria: Criterion[], referenceId: string | null) {
  const params = new URLSearchParams();
  for (const criterion of criteria) {
    if (criterion.values.length > 0) {
      params.set(criterion.type, criterion.values.join(','));
    }
  }
  if (referenceId) params.set('ref', referenceId);

  const query = params.toString();
  window.history.replaceState(null, '', query ? `/finder?${query}` : '/finder');
}

function matchesQuery(criteria: Criterion[], referenceId: string | null) {
  const params = new URLSearchParams();
  for (const criterion of criteria) {
    if (criterion.values.length > 0) {
      params.set(criterion.type, criterion.values.join(','));
    }
  }
  if (referenceId) params.set('ref', referenceId);
  return params.toString();
}

/* Inline icons. The project does not depend on an icon package, and these are
   the only four the module needs. */

function SearchIcon({ className = '' }: { className?: string }) {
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
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function ResetIcon({ className = '' }: { className?: string }) {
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
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  );
}

function CloseIcon({ className = '' }: { className?: string }) {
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
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

function PenIcon({ className = '' }: { className?: string }) {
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
      <path d="M4 20h4.2L19 9.2a2.1 2.1 0 0 0 0-3L17.8 5a2.1 2.1 0 0 0-3 0L4 15.8V20Z" />
      <path d="m13.4 6.4 4.2 4.2" />
    </svg>
  );
}

function CheckIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="m5 12.5 4.5 4.5L19 7" />
    </svg>
  );
}

/**
 * The seed-type follow-up: which seed types should the matches include?
 *
 * Shared by Fast growing, High yield and Compact height, whose numbers differ
 * by type. Two or three buttons, each a complete answer. The reference strain's
 * type decides the framing (see `seedTypeQuestion`), and the current
 * restriction is pre-selected so re-opening the question shows the state rather
 * than a blank slate.
 */
function SeedTypeFollowUp({
  reference,
  selected,
  onChoose,
}: {
  reference: FinderStrainSummary | null;
  selected: DurationScope | null;
  onChoose: (scope: DurationScope) => void;
}) {
  const choices = seedTypeScopeChoices(reference);

  return (
    <div className="flex flex-wrap gap-2">
      {choices.map((choice) => {
        const on = choice.value === selected;
        return (
          <button
            key={choice.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChoose(choice.value)}
            className={`inline-flex min-h-9 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ${
              on
                ? 'border-leaf-400 bg-leaf-400/18 text-leaf-300'
                : 'border-white/10 bg-ink-800 text-mist-300 hover:border-white/25 hover:text-mist-50'
            }`}
          >
            <span>{choice.label}</span>
            {on && <CheckIcon className="h-3.5 w-3.5 shrink-0" />}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Fast typewriter that starts only once its own line is on screen.
 *
 * The animated text is hidden from assistive tech; the full sentence is
 * exposed once, statically, so a screen reader announces it immediately instead
 * of spelling it out character by character.
 */
function TypedPrompt({
  text,
  onComplete,
}: {
  text: string;
  onComplete: (text: string) => void;
}) {
  const reduceMotion = Boolean(useReducedMotion());
  const promptRef = useRef<HTMLParagraphElement>(null);
  const [hasEnteredView, setHasEnteredView] = useState(reduceMotion);
  const [displayed, setDisplayed] = useState(reduceMotion ? text : '');
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (reduceMotion || hasEnteredView) return;

    const el = promptRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setHasEnteredView(true);
      return;
    }

    // 0.8 means the line must be substantially visible; typing behind the fold
    // would finish before the user ever sees it start.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHasEnteredView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.8 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [reduceMotion, hasEnteredView]);

  useEffect(() => {
    if (reduceMotion) {
      setDisplayed(text);
      onCompleteRef.current(text);
      return;
    }

    if (!hasEnteredView) {
      setDisplayed('');
      return;
    }

    setDisplayed('');
    let index = 0;
    const timer = window.setInterval(() => {
      // Two characters per tick at 18ms is roughly 110 chars/second: fast enough
      // to feel like the interface is keeping up, slow enough to read as typing.
      index += 2;
      if (index >= text.length) {
        setDisplayed(text);
        window.clearInterval(timer);
        onCompleteRef.current(text);
        return;
      }
      setDisplayed(text.slice(0, index));
    }, 18);

    return () => window.clearInterval(timer);
  }, [text, reduceMotion, hasEnteredView]);

  const isTyping = hasEnteredView && displayed.length < text.length;

  return (
    <p
      ref={promptRef}
      className="min-h-[24px] text-[15px] font-medium leading-relaxed text-mist-50"
    >
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {displayed}
        {isTyping && (
          <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 bg-leaf-400" />
        )}
      </span>
    </p>
  );
}

export function ConversationalFinder({
  initialCriteria,
  initialReferenceId,
  initialReference,
  initialMatches,
}: Props) {
  const prefersReducedMotion = useReducedMotion();

  const [criteria, setCriteria] = useState<Criterion[]>(initialCriteria);
  const [referenceId, setReferenceId] = useState<string | null>(
    initialReferenceId
  );
  const [reference, setReference] = useState<FinderStrainSummary | null>(
    initialReference
  );
  const [referenceSkipped, setReferenceSkipped] = useState(
    initialCriteria.length > 0 && !initialReferenceId
  );
  // Once the user has interacted, the two-column layout stays put. Snapping the
  // finder back to center on reset reads as a jolt: the user has already learned
  // the layout, so the right column should hold its place and say what it needs.
  const [engaged, setEngaged] = useState(
    initialCriteria.length > 0 || Boolean(initialReferenceId)
  );
  const [activeTrait, setActiveTrait] = useState<TraitType | null>(null);
  // Reopening the reference picker from row 1 keeps it inline at the top of the
  // answer list instead of sending the question to the bottom of the card.
  const [editingReference, setEditingReference] = useState(false);
  const [completedQuestion, setCompletedQuestion] = useState<string | null>(
    null
  );

  const [matches, setMatches] = useState<FinderMatchRow[]>(
    initialMatches.matches
  );
  const [total, setTotal] = useState(initialMatches.total);
  const [loadingMatches, setLoadingMatches] = useState(false);

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<FinderStrainSummary[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  // The suggestion list is portalled to the body. The finder column becomes a
  // scroll container next to the results panel, and a scroll container clips
  // absolutely-positioned children — so a list anchored inside it would be cut
  // off at the card's lower border.
  const searchAnchorRef = useRef<HTMLDivElement>(null);
  const inlineEditorRef = useRef<HTMLDivElement>(null);
  const [dropdownRect, setDropdownRect] = useState<{
    left: number;
    width: number;
    top: number | null;
    bottom: number | null;
    maxHeight: number;
  } | null>(null);

  // Flying-pill animation state. `inFlightValues` hides the value from the
  // summary until its pill lands, so the text appears to be written by the pill.
  const finderContainerRef = useRef<HTMLDivElement>(null);
  const subValueContainerRefs = useRef<
    Partial<Record<TraitType, HTMLDivElement | null>>
  >({});
  const subValueTextRefs = useRef<
    Partial<Record<TraitType, HTMLSpanElement | null>>
  >({});
  const flightIdRef = useRef(0);
  const [pendingFlight, setPendingFlight] = useState<PendingFlight | null>(null);
  const [flyingPills, setFlyingPills] = useState<FlyingPill[]>([]);
  const [inFlightValues, setInFlightValues] = useState<
    { id: number; traitType: TraitType; value: string }[]
  >([]);

  const matchRequestId = useRef(0);
  const suggestionRequestId = useRef(0);

  const commit = useCallback(
    (next: Criterion[], nextReference: string | null) => {
      setEngaged(true);
      setCriteria(next);
      setReferenceId(nextReference);
      syncUrl(next, nextReference);
      reportApply(next, nextReference);
    },
    []
  );

  // Re-query matches whenever the criteria or reference change. The request id
  // guard drops responses from superseded queries so fast pill taps cannot
  // flash stale results.
  useEffect(() => {
    if (criteria.length === 0 && !referenceId) {
      setMatches([]);
      setTotal(0);
      setReference(null);
      setLoadingMatches(false);
      return;
    }

    const requestId = ++matchRequestId.current;
    setLoadingMatches(true);

    const params = new URLSearchParams(matchesQuery(criteria, referenceId));
    params.set('offset', '0');
    params.set('limit', '5');

    void fetch(`/api/finder/matches?${params.toString()}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: FinderMatchesResponse | null) => {
        if (requestId !== matchRequestId.current) return;
        if (!data) return;
        setMatches(data.matches);
        setTotal(data.total);
        if (data.reference) setReference(data.reference);
      })
      .catch(() => {})
      .finally(() => {
        if (requestId === matchRequestId.current) setLoadingMatches(false);
      });
  }, [criteria, referenceId]);

  // Suggestions are fetched from Postgres as the user types. An empty field
  // still fetches so the dropdown opens on the most-viewed strains rather than
  // a blank box.
  useEffect(() => {
    if (!dropdownOpen) return;

    const requestId = ++suggestionRequestId.current;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      params.set('q', query.trim());
      params.set('limit', query.trim() ? '8' : '7');

      void fetch(`/api/finder/strains?${params.toString()}`)
        .then((response) => (response.ok ? response.json() : null))
        .then((data: { results: FinderStrainSummary[] } | null) => {
          if (requestId !== suggestionRequestId.current) return;
          if (!data) return;
          setSuggestions(data.results);
        })
        .catch(() => {});
    }, query.trim() ? 120 : 0);

    return () => window.clearTimeout(timer);
  }, [query, dropdownOpen]);

  // Keep the portalled list glued to its input. The finder column scrolls
  // internally, so the anchor moves without the window resizing; a capture-phase
  // scroll listener catches that scroll before it reaches the window.
  useLayoutEffect(() => {
    if (!dropdownOpen) {
      setDropdownRect(null);
      return;
    }

    const measure = () => {
      const anchor = searchAnchorRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();

      // The list hangs below the field unless there is no room, in which case it
      // flips above. Either way it is capped to the space that actually exists.
      const spaceBelow = window.innerHeight - rect.bottom - ANCHOR_GAP - VIEWPORT_MARGIN;
      const spaceAbove = rect.top - ANCHOR_GAP - VIEWPORT_MARGIN;
      const openUp = spaceBelow < MIN_LIST_HEIGHT && spaceAbove > spaceBelow;

      setDropdownRect({
        left: rect.left,
        width: rect.width,
        top: openUp ? null : rect.bottom + ANCHOR_GAP,
        bottom: openUp ? window.innerHeight - rect.top + ANCHOR_GAP : null,
        maxHeight: Math.max(
          MIN_LIST_HEIGHT,
          Math.min(MAX_LIST_HEIGHT, openUp ? spaceAbove : spaceBelow)
        ),
      });
    };

    measure();
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [dropdownOpen]);

  useEffect(() => {
    setHighlighted(0);
  }, [query, suggestions.length]);

  // Keyboard navigation moves the highlight; a highlighted option scrolled out
  // of the list would be invisible, so keep it in view. Adjusting scrollTop by
  // hand rather than using scrollIntoView: the list is fixed-positioned, and
  // scrollIntoView would also scroll the page behind it.
  const suggestionListRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!dropdownOpen) return;
    const list = suggestionListRef.current;
    if (!list) return;
    const active = list.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!active) return;

    const listBox = list.getBoundingClientRect();
    const activeBox = active.getBoundingClientRect();
    if (activeBox.top < listBox.top) {
      list.scrollTop -= listBox.top - activeBox.top;
    } else if (activeBox.bottom > listBox.bottom) {
      list.scrollTop += activeBox.bottom - listBox.bottom;
    }
  }, [highlighted, dropdownOpen]);

  // The source rect was captured at click time; the destination is measured
  // here, after the summary row has rendered. Measuring before the click would
  // miss a row that does not exist yet (first value for a trait).
  useLayoutEffect(() => {
    if (!pendingFlight) return;

    const container = finderContainerRef.current;
    const target = subValueContainerRefs.current[pendingFlight.traitType];

    if (!container || !target) {
      setInFlightValues((current) =>
        current.filter((item) => item.id !== pendingFlight.id)
      );
      setPendingFlight(null);
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const textEl = subValueTextRefs.current[pendingFlight.traitType];

    let toX = targetRect.left - containerRect.left - container.clientLeft - 8;
    let toY =
      targetRect.top -
      containerRect.top -
      container.clientTop -
      (pendingFlight.height - targetRect.height) / 2;

    // With existing values the pill lands at the end of the text run, not at
    // the start of the container.
    if (pendingFlight.hadValues && textEl) {
      const textRect = textEl.getBoundingClientRect();
      const maxX = Math.max(
        toX,
        containerRect.width - Math.min(pendingFlight.width, 130) - 24
      );
      toX = Math.min(
        textRect.right - containerRect.left - container.clientLeft + 4,
        maxX
      );
      toY =
        textRect.top -
        containerRect.top -
        container.clientTop -
        (pendingFlight.height - textRect.height) / 2;
    }

    setFlyingPills((current) => [
      ...current,
      {
        id: pendingFlight.id,
        traitType: pendingFlight.traitType,
        value: pendingFlight.value,
        label: pendingFlight.label,
        color: pendingFlight.color,
        fromX: pendingFlight.fromX,
        fromY: pendingFlight.fromY,
        toX,
        toY,
      },
    ]);
    setPendingFlight(null);
  }, [pendingFlight]);

  const handleFlightComplete = useCallback((pill: FlyingPill) => {
    setFlyingPills((current) => current.filter((item) => item.id !== pill.id));
    setInFlightValues((current) =>
      current.filter((item) => item.id !== pill.id)
    );
  }, []);

  const loadMore = useCallback(async () => {
    if (criteria.length === 0 && !referenceId) return false;

    // Append 10 more below whatever is already shown. The first five are the
    // initial glimpse; from there each click extends the visible runway.
    const params = new URLSearchParams(matchesQuery(criteria, referenceId));
    params.set('offset', String(matches.length));
    params.set('limit', '10');

    const response = await fetch(`/api/finder/matches?${params.toString()}`);
    if (!response.ok) return false;
    const data = (await response.json()) as FinderMatchesResponse;
    setMatches((current) => [...current, ...data.matches]);
    setTotal(data.total);
    return data.matches.length > 0;
  }, [criteria, referenceId, matches.length]);

  const setCriterion = (type: TraitType, values: string[]) => {
    const exists = criteria.some((item) => item.type === type);
    const next = values.length
      ? exists
        ? criteria.map((item) => (item.type === type ? { type, values } : item))
        : [...criteria, { type, values }]
      : criteria.filter((item) => item.type !== type);

    commit(next, referenceId);
  };

  const toggleValue = (
    type: TraitType,
    value: string,
    label: string,
    color: string | undefined,
    multi: boolean,
    event: React.MouseEvent<HTMLButtonElement>
  ) => {
    const current = criteria.find((item) => item.type === type)?.values ?? [];
    const isDeselecting = current.includes(value);

    // Deselecting is not a flight: the pill is leaving, not arriving.
    if (!isDeselecting && !prefersReducedMotion) {
      const container = finderContainerRef.current;
      if (container) {
        const buttonRect = event.currentTarget.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const id = ++flightIdRef.current;

        setPendingFlight({
          id,
          traitType: type,
          value,
          label,
          fromX: buttonRect.left - containerRect.left - container.clientLeft,
          fromY: buttonRect.top - containerRect.top - container.clientTop,
          width: buttonRect.width,
          height: buttonRect.height,
          hadValues: current.length > 0,
          color,
        });
        setInFlightValues((items) => [
          ...items,
          { id, traitType: type, value },
        ]);
      }
    }

    if (!multi) {
      setCriterion(type, isDeselecting ? [] : [value]);
      setActiveTrait(null);
      return;
    }

    if (isDeselecting) {
      setCriterion(
        type,
        current.filter((item) => item !== value)
      );
      return;
    }

    // Three notes is the mockup's cap; the scorer treats them as equally
    // weighted, so a long list would not add signal, only noise.
    setCriterion(type, [...current, value].slice(-3));
  };

  const chooseTrait = (type: TraitType) => {
    const spec = FINDER_OPTIONS[type];

    // Range traits open their slider instead of committing the seeded default;
    // the value is only recorded once the user moves it or accepts it.
    if (spec.range) {
      setActiveTrait(type);
      return;
    }

    // Fast growing, High yield and Compact height ask which seed types to
    // include — unless that answer is already on the table. An earlier
    // Autoflower or Photoperiod choice settled it, so re-asking would be a
    // question with a pre-selected answer.
    if (spec.followUp === 'seed-type') {
      if (seedTypeFilter(criteria) !== null) {
        setCriterion(type, [spec.values[0].value]);
        setActiveTrait(null);
        return;
      }
      setActiveTrait(type);
      return;
    }

    // Single-choice traits with one possible value ("Autoflower") are a direct
    // statement, not a question: commit instead of opening a one-item panel.
    if (!spec.multi && spec.values.length === 1) {
      if (type === 'autoflower' || type === 'photoperiod') {
        commitWithTypeFilter(type);
        setActiveTrait(null);
        return;
      }
      setCriterion(type, [spec.values[0].value]);
      setActiveTrait(null);
      return;
    }

    setActiveTrait(type);
  };

  /**
   * Commits a seed-type restriction, clearing the opposite one first.
   *
   * A strain is an autoflower or a photoperiod, never both, so holding both
   * criteria is a contradiction rather than a union. Picking one replaces the
   * other instead of leaving an empty result set.
   */
  const commitWithTypeFilter = (type: 'autoflower' | 'photoperiod') => {
    const cleared = criteria.filter(
      (criterion) =>
        criterion.type !== 'autoflower' && criterion.type !== 'photoperiod'
    );
    commit([...cleared, { type, values: ['any'] }], referenceId);
  };

  /**
   * Applies a seed-type follow-up (Fast growing, High yield, Compact height).
   *
   * The answer is two facts at once: "this trait matters" and which seed types
   * are on the table. The type restriction is committed as the existing
   * Autoflower / Photoperiod criterion, so the summary row explains the
   * exclusion instead of hiding it inside the trait's question.
   *
   * Other seed-type-sensitive criteria already on the run keep their own value:
   * answering "Compact height: both types" must not drop a "Fast growing"
   * criterion that had settled on autoflowers. The type criteria are shared, so
   * the latest answer wins for all of them — that is the honest reading of a
   * single global filter — but the traits themselves are never removed.
   */
  const applySeedTypeScope = (trait: TraitType, scope: DurationScope) => {
    const typeCriterion: Criterion | null =
      scope === 'autoflower'
        ? { type: 'autoflower', values: ['any'] }
        : scope === 'photoperiod'
          ? { type: 'photoperiod', values: ['any'] }
          : null;

    // Update the edited trait and any existing seed-type row in place so
    // editing a row never moves it to the end of the list.
    let placedTrait = false;
    let placedType = false;
    const next: Criterion[] = [];

    for (const criterion of criteria) {
      if (criterion.type === trait) {
        if (!placedTrait) {
          next.push({ type: trait, values: ['any'] });
          placedTrait = true;
        }
        continue;
      }

      if (
        criterion.type === 'autoflower' ||
        criterion.type === 'photoperiod'
      ) {
        if (!placedType) {
          if (typeCriterion) next.push(typeCriterion);
          placedType = true;
        }
        continue;
      }

      next.push(criterion);
    }

    if (!placedTrait) next.push({ type: trait, values: ['any'] });
    if (!placedType && typeCriterion) next.push(typeCriterion);

    commit(next, referenceId);
    setActiveTrait(null);
  };

  /**
   * The scope currently in force, for pre-selecting an option.
   *
   * Returns null when the current restriction is not one of the choices offered
   * (a photoperiod filter while the reference is an autoflower, say): pressing
   * a button the user never pressed would be a lie.
   */
  const currentDurationScope: DurationScope = (() => {
    const filter = seedTypeFilter(criteria);
    if (filter === 'Autoflower') return 'autoflower';
    if (filter === 'Photoperiod') return 'photoperiod';
    return 'both';
  })();

  const chooseReference = (choice: ReferenceChoice) => {
    setReferenceSkipped(false);
    setEditingReference(false);
    setQuery('');
    setDropdownOpen(false);
    // Naming a strain makes the run about it; criteria already chosen stay and
    // become answers about that strain.
    commit(criteria, choice.id);
    setReference({
      id: choice.id,
      breederSlug: choice.breederSlug,
      slug: choice.slug,
      name: choice.name,
      breeder: choice.breeder,
      breederCode: choice.breederCode,
      seedType: choice.seedType,
      sativaRatio: null,
      durationWeeks: null,
      yieldGPlant: null,
      heightCm: null,
      odorLevel: null,
    });
  };

  /**
   * Leaves the run in the "skipped" state: the #1 row stays on screen reading
   * "Not selected", the way it looks when a run starts without a strain.
   *
   * The `reference` object must be cleared too, not just the id. The ranking
   * already stops using it, but the summary row reads from this object, so
   * keeping it would show a strain the results no longer consider.
   */
  const skipReference = () => {
    setReferenceSkipped(true);
    setEditingReference(false);
    setReference(null);
    setQuery('');
    setDropdownOpen(false);
    commit(criteria, null);
  };

  const clearReference = () => {
    setReferenceSkipped(false);
    setEditingReference(false);
    setReference(null);
    commit(criteria, null);
  };

  const openReferenceEditor = () => {
    setActiveTrait(null);
    setEditingReference(true);
    setQuery('');
    setDropdownOpen(false);
  };

  const cancelReferenceEditor = () => {
    setEditingReference(false);
    setQuery('');
    setDropdownOpen(false);
  };

  const reset = () => {
    setActiveTrait(null);
    setEditingReference(false);
    setReferenceSkipped(false);
    setReference(null);
    setQuery('');
    setDropdownOpen(false);
    setMatches([]);
    setTotal(0);
    setFlyingPills([]);
    setInFlightValues([]);
    setPendingFlight(null);
    commit([], null);
  };

  const step1Done = Boolean(referenceId) || referenceSkipped;
  const hasAnyInput = step1Done || criteria.length > 0 || editingReference;
  const hasLiveMatches = matches.length > 0;
  // The docked layout is a function of engagement, not of whether results
  // happen to exist right now.
  const isDocked = engaged || hasLiveMatches;

  // A seed-type follow-up is about the type filter, so the Autoflower /
  // Photoperiod pills must not be offered as a separate question while one is
  // open.
  const seedTypeFollowUpOpen = activeTrait !== null && isSeedTypeTrait(activeTrait);

  const remaining = TRAIT_ORDER.filter((type) => {
    if (criteria.some((criterion) => criterion.type === type)) return false;
    if (seedTypeFollowUpOpen && (type === 'autoflower' || type === 'photoperiod')) {
      return false;
    }
    return true;
  });

  const question = useMemo(() => {
    if (editingReference || !step1Done) {
      return 'Can you provide the name of a strain you tried and liked?';
    }
    if (activeTrait) return questionFor(activeTrait, reference);
    if (criteria.length === 0) {
      return reference
        ? `What did you like the most about ${reference.name} (${reference.breederCode})?`
        : 'What is the most important thing you look for in a strain?';
    }
    if (remaining.length === 0) {
      return 'You have added every available characteristic. Pick any match to compare, or edit your picks above.';
    }
    return reference
      ? `What else did you like about ${reference.name} (${reference.breederCode})?`
      : 'What else is important to you in a strain?';
  }, [
    editingReference,
    step1Done,
    activeTrait,
    criteria.length,
    reference,
    remaining.length,
  ]);

  const questionRevealed = Boolean(prefersReducedMotion) || completedQuestion === question;

  const onSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!dropdownOpen && (event.key === 'ArrowDown' || event.key === 'Enter')) {
      setDropdownOpen(true);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlighted((index) => Math.min(suggestions.length - 1, index + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlighted((index) => Math.max(0, index - 1));
    } else if (event.key === 'Enter' && suggestions[highlighted]) {
      event.preventDefault();
      const choice = suggestions[highlighted];
      chooseReference({
        id: choice.id,
        breederSlug: choice.breederSlug,
        slug: choice.slug,
        name: choice.name,
        breeder: choice.breeder,
        breederCode: choice.breederCode,
        seedType: choice.seedType,
      });
    } else if (event.key === 'Escape') {
      setDropdownOpen(false);
    }
  };

  // Where the portalled list sits: under the field, or above it when the field
  // is near the bottom of the viewport. Height is capped to the room that is
  // actually left, so the list always ends on screen instead of at the card's
  // border.
  const dropdownStyle: React.CSSProperties = (() => {
    if (!dropdownRect) return { display: 'none' };
    return {
      position: 'fixed',
      left: dropdownRect.left,
      width: dropdownRect.width,
      maxHeight: dropdownRect.maxHeight,
      // Anchor to whichever edge keeps the list inside the viewport.
      ...(dropdownRect.bottom !== null
        ? { bottom: dropdownRect.bottom }
        : { top: dropdownRect.top ?? 0 }),
    };
  })();

  const activeSpec = activeTrait ? FINDER_OPTIONS[activeTrait] : null;
  const activeValues = activeTrait
    ? criteria.find((criterion) => criterion.type === activeTrait)?.values ?? []
    : [];

  // The slider reads from the committed value, so re-opening the trait resumes
  // where the user left it rather than snapping back to centered.
  const balanceValue = Number(
    criteria.find((criterion) => criterion.type === 'balance')?.values[0] ?? '50'
  );

  const referenceSearchField = (
    <motion.div
      ref={searchAnchorRef}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
      className="relative min-w-0 flex-1"
    >
      <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mist-500" />
      <input
        ref={searchInputRef}
        type="text"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setDropdownOpen(true);
        }}
        onFocus={() => setDropdownOpen(true)}
        onBlur={() => window.setTimeout(() => setDropdownOpen(false), 160)}
        onKeyDown={onSearchKeyDown}
        placeholder="Type a strain (e.g. Gorilla Cookies)..."
        aria-label="Search for a strain you tried and liked"
        role="combobox"
        aria-expanded={dropdownOpen}
        aria-controls="strain-suggestions"
        aria-autocomplete="list"
        aria-activedescendant={
          dropdownOpen && suggestions[highlighted]
            ? `strain-suggestion-${suggestions[highlighted].id}`
            : undefined
        }
        autoComplete="off"
        className="h-11 w-full rounded-lg border border-white/15 bg-ink-950 pl-10 pr-4 text-sm text-mist-50 transition-colors placeholder:text-mist-600 focus:border-leaf-400/80 focus:outline-none focus:ring-1 focus:ring-leaf-400/50"
      />

      {dropdownOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={suggestionListRef}
            id="strain-suggestions"
            role="listbox"
            style={dropdownStyle}
            className="z-50 overflow-y-auto overscroll-contain rounded-xl border border-white/[0.12] bg-ink-850 shadow-2xl"
          >
            {suggestions.length === 0 ? (
              <div className="px-4 py-3 text-xs leading-relaxed text-mist-500">
                No strains match “{query}”. Try another name or{' '}
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={skipReference}
                  className="font-medium text-leaf-300 underline underline-offset-2 transition-colors hover:text-leaf-300/80"
                >
                  skip
                </button>
                .
              </div>
            ) : (
              <ul>
                {suggestions.map((candidate, index) => (
                  <li
                    key={candidate.id}
                    id={`strain-suggestion-${candidate.id}`}
                    role="option"
                    aria-selected={index === highlighted}
                  >
                    <button
                      type="button"
                      onMouseDown={(event) => {
                        // Keep focus in the input so the click lands
                        // before the blur timeout closes the list.
                        event.preventDefault();
                        chooseReference({
                          id: candidate.id,
                          breederSlug: candidate.breederSlug,
                          slug: candidate.slug,
                          name: candidate.name,
                          breeder: candidate.breeder,
                          breederCode: candidate.breederCode,
                          seedType: candidate.seedType,
                        });
                      }}
                      onMouseEnter={() => setHighlighted(index)}
                      className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors ${
                        index === highlighted
                          ? 'bg-leaf-400/12 text-mist-50'
                          : 'text-mist-300 hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {candidate.name}
                        </span>
                        <span className="block truncate text-xs text-mist-500">
                          {candidate.breeder} · {candidate.seedType}
                        </span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>,
          document.body
        )}
    </motion.div>
  );

  // The initial question keeps its explanatory skip row; reopening the picker
  // from row 1 shows just the field and a way back out.
  const referenceControls = (
    <div className="flex flex-col gap-3">
      {referenceSearchField}

      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="flex items-center justify-between gap-3"
      >
        <span className="text-xs text-mist-600">
          Or skip to choose by traits directly
        </span>
        <button
          type="button"
          onClick={skipReference}
          className="shrink-0 whitespace-nowrap rounded-lg border border-white/10 bg-ink-800 px-4 py-2 text-xs font-medium text-mist-300 transition-colors hover:bg-ink-700"
        >
          Skip
        </button>
      </motion.div>
    </div>
  );

  const inlineReferenceControls = (
    <div className="flex items-start gap-2">
      {referenceSearchField}
      <button
        type="button"
        onClick={cancelReferenceEditor}
        className="h-11 shrink-0 whitespace-nowrap rounded-lg border border-white/10 bg-ink-800 px-4 text-xs font-medium text-mist-300 transition-colors hover:bg-ink-700"
      >
        Cancel
      </button>
    </div>
  );

  // Shared by a newly opened trait question at the bottom of the card and an
  // existing row rebuilt inline beneath that row.
  const traitControls = activeSpec ? (
    <div className="flex flex-col gap-3">
      {activeSpec.followUp === 'seed-type' ? (
        <SeedTypeFollowUp
          reference={reference}
          selected={currentDurationScope}
          onChoose={(scope) => applySeedTypeScope(activeTrait!, scope)}
        />
      ) : activeSpec.range ? (
        <BalanceSlider
          value={balanceValue}
          min={activeSpec.range.min}
          max={activeSpec.range.max}
          step={activeSpec.range.step}
          onChange={(next) => setCriterion('balance', [String(next)])}
          onDone={() => setActiveTrait(null)}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          {activeSpec.values.map((option, index) => {
            const on = activeValues.includes(option.value);
            return (
              <motion.button
                key={option.value}
                type="button"
                aria-pressed={on}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: 0.16,
                  // Long lists (19 flavors, 10 effects) would take over a
                  // second if every pill waited its turn.
                  delay: prefersReducedMotion
                    ? 0
                    : index * (activeSpec.values.length > 12 ? 0.02 : 0.036),
                  ease: [0.16, 1, 0.3, 1],
                }}
                onClick={(event) =>
                  toggleValue(
                    activeTrait!,
                    option.value,
                    option.label,
                    option.color,
                    activeSpec.multi,
                    event
                  )
                }
                className={`inline-flex min-h-9 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ${
                  on
                    ? 'border-leaf-400 bg-leaf-400/18 text-leaf-300'
                    : 'border-white/10 bg-ink-800 text-mist-300 hover:border-white/25 hover:text-mist-50'
                }`}
              >
                {option.color && activeTrait === 'flavor' ? (
                  <FlavorIcon
                    flavor={option.value}
                    color={option.color}
                    className="h-3.5 w-3.5 shrink-0"
                  />
                ) : option.color && activeTrait === 'effects' ? (
                  <EffectIcon
                    effect={option.value}
                    color={option.color}
                    className="h-3.5 w-3.5 shrink-0"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={
                      option.color
                        ? { backgroundColor: option.color }
                        : undefined
                    }
                  />
                )}
                <span>{option.label}</span>
                {on && <CheckIcon className="h-3.5 w-3.5 shrink-0" />}
              </motion.button>
            );
          })}
        </div>
      )}

      {activeSpec.multi && (
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-xs text-mist-500">
            Select up to 3{' '}
            {activeTrait === 'effects' ? 'effects' : 'flavor notes'}
          </span>
          <button
            type="button"
            onClick={() => {
              if (activeValues.length === 0 && activeTrait) {
                setCriterion(activeTrait, []);
              }
              setActiveTrait(null);
            }}
            className="shrink-0 whitespace-nowrap rounded-lg bg-leaf-400 px-4 py-2 text-xs font-semibold text-ink-950 transition-colors hover:bg-leaf-300"
          >
            {activeValues.length > 0
              ? 'Continue'
              : activeTrait === 'effects'
                ? 'Any effect works'
                : 'Any flavor works'}
          </button>
        </div>
      )}
    </div>
  ) : null;

  const inlineTraitEditing =
    activeTrait !== null &&
    criteria.some((criterion) => criterion.type === activeTrait);
  const inlineEditing = editingReference || inlineTraitEditing;

  // Bring the inline editor into view when it opens, so a row near the bottom
  // of a long list is still editable.
  useEffect(() => {
    if (!inlineEditing) return;
    const timer = window.setTimeout(() => {
      inlineEditorRef.current?.scrollIntoView({
        block: 'nearest',
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [inlineEditing, activeTrait, editingReference, prefersReducedMotion]);

  return (
    <div className="flex flex-col items-start lg:flex-row">
      {/* Balances the right column while idle so the finder sits centered, then
          collapses so the finder docks left the moment matches appear. */}
      <div
        aria-hidden="true"
        className={`hidden shrink-0 basis-0 transition-[flex-grow] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none lg:block ${
          isDocked ? 'grow-0' : 'grow'
        }`}
      />

      <div
        className={`w-full shrink-0 transition-[width] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:overscroll-contain ${
          isDocked
            ? 'lg:w-[350px] xl:w-[385px]'
            : 'mx-auto max-w-[660px] lg:mx-0 lg:w-[660px] lg:max-w-none'
        }`}
      >
        <div ref={finderContainerRef} className="relative rounded-xl border border-white/[0.08] bg-ink-850">
        {/* Header: full title and explainer while the run is untouched, then a
            compact bar once there is something to reset. */}
        <div
          className={`flex justify-between gap-3 border-b border-white/[0.07] px-4 sm:px-5 ${
            hasAnyInput ? 'items-center py-3.5' : 'items-start py-4'
          }`}
        >
          <div className="min-w-0">
            <h1 className="font-display text-lg font-semibold tracking-tight text-mist-50 sm:text-xl">
              Find Your Next Perfect Smoke
            </h1>
            {!hasAnyInput && (
              <p className="mt-1 text-xs leading-relaxed text-mist-500 sm:text-[13px]">
                Start with a strain you enjoyed or jump straight into the traits
                that matter most to you.
              </p>
            )}
          </div>

          {hasAnyInput && (
            <button
              type="button"
              onClick={reset}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-mist-500 transition-colors hover:bg-white/[0.05] hover:text-mist-50"
            >
              <ResetIcon className="h-3.5 w-3.5" />
              <span>Start over</span>
            </button>
          )}
        </div>

        <div className="flex flex-col gap-4 p-4 sm:p-5">
          {/* Answers so far, numbered in the order they were given. */}
          {hasAnyInput && (
            <ul className="flex flex-col gap-2 border-b border-white/[0.06] pb-3.5">
              {step1Done && (
                <li className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-ink-800/70 px-3 py-2.5">
                    <div className="flex min-w-0 items-start gap-2">
                      <span className="w-4 shrink-0 pt-0.5 font-mono text-xs tabular-nums text-mist-600">
                        1.
                      </span>
                      <div className="min-w-0">
                        <span className="block text-sm font-semibold leading-snug text-mist-50">
                          The strain you enjoyed
                        </span>
                        <div className="mt-0.5 text-xs leading-snug">
                          {reference ? (
                            <a
                              href={strainPath(reference.breederSlug, reference.slug)}
                              className="font-medium text-leaf-300 underline decoration-leaf-300/45 underline-offset-2 transition-colors hover:text-leaf-300/80"
                            >
                              {reference.name}
                              <span className="ml-1 font-mono text-[11px] no-underline text-mist-500">
                                ({reference.breederCode})
                              </span>
                            </a>
                          ) : (
                            <span className="text-mist-500">Not selected</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={openReferenceEditor}
                        className="whitespace-nowrap rounded px-1.5 py-1 text-xs text-mist-500 transition-colors hover:text-mist-50"
                      >
                        {reference ? 'Change' : 'Select'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTrait(null);
                          // Removing a chosen strain leaves the row in place as
                          // "Not selected" — the same state as skipping from the
                          // start — rather than collapsing the whole step and
                          // yanking the layout back to its first-question shape.
                          // Only when there is no strain to remove does × mean
                          // "go back and ask me again".
                          if (reference) {
                            skipReference();
                          } else {
                            clearReference();
                          }
                        }}
                        aria-label={
                          reference ? 'Remove reference strain' : 'Reset strain step'
                        }
                        className="rounded p-1 text-mist-500 transition-colors hover:text-red-400"
                      >
                        <CloseIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {editingReference && (
                    <div
                      ref={inlineEditorRef}
                      className="ml-6 border-l border-white/[0.08] pl-3"
                    >
                      {inlineReferenceControls}
                    </div>
                  )}
                </li>
              )}

              <AnimatePresence initial={false}>
                {criteria.map((criterion, index) => {
                  const spec = FINDER_OPTIONS[criterion.type];
                  // Range traits always show their value line (a percentage, not
                  // a list of option labels); discrete single-option traits
                  // ("Autoflower") have nothing extra to report. The seed-type
                  // traits are the exception: their single value hides the
                  // seed-type answer they committed alongside, so that answer
                  // belongs on the row.
                  const hasSubOptions =
                    spec.values.length > 1 ||
                    Boolean(spec.range) ||
                    Boolean(spec.followUp);
                  // Hide values whose pill is still airborne; the summary text
                  // should appear to be written when the pill lands.
                  const visibleValues = criterion.values.filter(
                    (value) =>
                      !inFlightValues.some(
                        (item) =>
                          item.traitType === criterion.type &&
                          item.value === value
                      )
                  );
                  const labels = spec.followUp
                    ? [seedTypeScopeLabel(criteria)]
                    : spec.range
                      ? visibleValues.map((value) => balanceLabel(Number(value)))
                      : visibleValues.map(
                          (value) =>
                            spec.values.find((option) => option.value === value)?.label ??
                            value
                        );
                  // A row created by this very click must be at full height
                  // before the flight is measured; otherwise the target is the
                  // collapsed top edge of a height-0 row.
                  const isFlightTarget = pendingFlight?.traitType === criterion.type;
                  const seedTypeScope = spec.followUp
                    ? seedTypeFilter(criteria)
                    : null;

                  return (
                    <motion.li
                      key={criterion.type}
                      initial={
                        prefersReducedMotion || isFlightTarget
                          ? false
                          : { opacity: 0, height: 0 }
                      }
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={prefersReducedMotion ? undefined : { opacity: 0, height: 0 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-ink-800/70 px-3 py-2.5">
                        <div className="flex min-w-0 items-start gap-2">
                          <span className="w-4 shrink-0 pt-0.5 font-mono text-xs tabular-nums text-mist-600">
                            {index + 2}.
                          </span>
                          <div className="min-w-0">
                            <span className="block text-sm font-semibold leading-snug text-mist-50">
                              {spec.label}
                            </span>
                            {hasSubOptions && (
                              <div
                                ref={(el) => {
                                  subValueContainerRefs.current[criterion.type] = el;
                                }}
                                className="mt-0.5 text-xs leading-snug"
                              >
                                {labels.length > 0 ? (
                                  (criterion.type === 'flavor' ||
                                    criterion.type === 'effects') &&
                                  visibleValues.length > 0 ? (
                                    <span
                                      ref={(el) => {
                                        subValueTextRefs.current[criterion.type] = el;
                                      }}
                                      className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-medium text-leaf-300"
                                    >
                                      {visibleValues.map((value) => {
                                        const option = spec.values.find(
                                          (item) => item.value === value
                                        );
                                        return (
                                          <span
                                            key={value}
                                            className="inline-flex items-center gap-1.5"
                                          >
                                            {criterion.type === 'flavor' ? (
                                              <FlavorIcon
                                                flavor={value}
                                                color={option?.color}
                                                className="h-3.5 w-3.5 shrink-0"
                                              />
                                            ) : (
                                              <EffectIcon
                                                effect={value}
                                                color={option?.color}
                                                className="h-3.5 w-3.5 shrink-0"
                                              />
                                            )}
                                            <span>{option?.label ?? value}</span>
                                          </span>
                                        );
                                      })}
                                    </span>
                                  ) : criterion.type === 'balance' ? (
                                    <span
                                      ref={(el) => {
                                        subValueTextRefs.current[criterion.type] = el;
                                      }}
                                      className="inline-flex items-center gap-1.5 font-medium text-leaf-300"
                                    >
                                      <BalanceViewIcon className="h-3.5 w-3.5 shrink-0" />
                                      <span>{labels.join(', ')}</span>
                                    </span>
                                  ) : spec.followUp ? (
                                    <span
                                      ref={(el) => {
                                        subValueTextRefs.current[criterion.type] = el;
                                      }}
                                      className="inline-flex items-center gap-1.5 font-medium text-leaf-300"
                                    >
                                      {seedTypeScope === 'Autoflower' ? (
                                        <AutoflowerViewIcon className="h-3.5 w-3.5 shrink-0" />
                                      ) : seedTypeScope === 'Photoperiod' ? (
                                        <PhotoperiodViewIcon className="h-3.5 w-3.5 shrink-0" />
                                      ) : (
                                        <span
                                          aria-hidden="true"
                                          className="inline-flex shrink-0 items-center gap-0.5"
                                        >
                                          <AutoflowerViewIcon className="h-3 w-3" />
                                          <PhotoperiodViewIcon className="h-3 w-3" />
                                        </span>
                                      )}
                                      <span>{labels.join(', ')}</span>
                                    </span>
                                  ) : (
                                    <span
                                      ref={(el) => {
                                        subValueTextRefs.current[criterion.type] = el;
                                      }}
                                      className="font-medium text-leaf-300"
                                    >
                                      {labels.join(', ')}
                                    </span>
                                  )
                                ) : (
                                  <span
                                    ref={(el) => {
                                      subValueTextRefs.current[criterion.type] = el;
                                    }}
                                    className="text-mist-500"
                                  >
                                    Not selected
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {hasSubOptions &&
                            activeTrait !== criterion.type &&
                            (criterion.values.length > 0 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingReference(false);
                                  setActiveTrait(criterion.type);
                                }}
                                aria-label={`Edit ${spec.label}`}
                                title={`Edit ${spec.label}`}
                                className="rounded p-1 text-mist-500 transition-colors hover:bg-white/[0.05] hover:text-mist-50"
                              >
                                <PenIcon className="h-3.5 w-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingReference(false);
                                  setActiveTrait(criterion.type);
                                }}
                                className="whitespace-nowrap rounded px-1.5 py-1 text-xs text-mist-500 transition-colors hover:text-mist-50"
                              >
                                Select
                              </button>
                            ))}
                          <button
                            type="button"
                            onClick={() => {
                              if (activeTrait === criterion.type) setActiveTrait(null);
                              setCriterion(criterion.type, []);
                            }}
                            aria-label={`Remove ${spec.label}`}
                            className="rounded p-1 text-mist-500 transition-colors hover:text-red-400"
                          >
                            <CloseIcon className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {inlineTraitEditing && activeTrait === criterion.type && (
                        <div
                          ref={inlineEditorRef}
                          className="ml-6 mt-2 border-l border-white/[0.08] pl-3"
                        >
                          {traitControls}
                        </div>
                      )}
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          )}

          {/* The typed question, and the controls that answer it. While an
              existing row is being edited, that prompt and its controls render
              inline under the row instead. */}
          {!inlineEditing && (
            <div className="flex flex-col gap-3.5">
              <TypedPrompt
                key={question}
                text={question}
                onComplete={setCompletedQuestion}
              />

              {/* STEP 1: name a strain, or skip to traits. */}
              {!step1Done && questionRevealed && referenceControls}

              {/* STEP 2B: values for the trait being answered. */}
              {step1Done && activeSpec && questionRevealed && traitControls}

              {/* STEP 3: traits still available. */}
              {step1Done &&
                !activeSpec &&
                remaining.length > 0 &&
                questionRevealed && (
                  <div className="flex flex-wrap gap-2">
                    {remaining.map((type, index) => (
                      <motion.button
                        key={type}
                        type="button"
                        layout={prefersReducedMotion ? false : 'position'}
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 6, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{
                          duration: 0.16,
                          delay: prefersReducedMotion ? 0 : index * 0.04,
                          ease: [0.16, 1, 0.3, 1],
                          layout: { duration: 0.16, ease: [0.16, 1, 0.3, 1] },
                        }}
                        onClick={() => chooseTrait(type)}
                        className="min-h-[38px] whitespace-nowrap rounded-full border border-white/10 bg-ink-800 px-3.5 py-2 text-xs font-medium text-mist-300 transition-colors hover:border-white/25 hover:bg-ink-700 hover:text-mist-50"
                      >
                        {FINDER_OPTIONS[type].label}
                      </motion.button>
                    ))}
                  </div>
                )}
            </div>
          )}
        </div>

        {/* Airborne pills gliding into their numbered summary slots. */}
        {!prefersReducedMotion && flyingPills.length > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-40 overflow-visible"
          >
            {flyingPills.map((pill) => {
              const dx = pill.toX - pill.fromX;
              const dy = pill.toY - pill.fromY;
              // A small sideways arc keeps short vertical hops from looking
              // like a straight drop.
              const arcOffset = Math.abs(dx) < 90 ? (dx >= 0 ? -14 : 14) : 0;
              const midX = pill.fromX + dx * 0.45 + arcOffset;
              const midY = pill.fromY + dy * 0.56;

              return (
                <motion.div
                  key={pill.id}
                  initial={{
                    x: pill.fromX,
                    y: pill.fromY,
                    scale: 1,
                    opacity: 1,
                  }}
                  animate={{
                    x: [pill.fromX, midX, pill.toX],
                    y: [pill.fromY, midY, pill.toY],
                    scale: [1, 1.05, 0.88],
                    opacity: [1, 1, 0.9, 0],
                  }}
                  transition={{
                    duration: 0.34,
                    ease: [0.22, 1, 0.36, 1],
                    x: {
                      duration: 0.34,
                      times: [0, 0.48, 1],
                      ease: [0.22, 1, 0.36, 1],
                    },
                    y: {
                      duration: 0.34,
                      times: [0, 0.48, 1],
                      ease: [0.22, 1, 0.36, 1],
                    },
                    scale: {
                      duration: 0.34,
                      times: [0, 0.4, 1],
                      ease: [0.22, 1, 0.36, 1],
                    },
                    opacity: {
                      duration: 0.34,
                      times: [0, 0.68, 0.88, 1],
                      ease: 'linear',
                    },
                  }}
                  onAnimationComplete={() => handleFlightComplete(pill)}
                  className="absolute left-0 top-0 inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-leaf-400/75 bg-leaf-400/10 px-3.5 py-2 text-xs font-medium text-leaf-300 shadow-lg will-change-transform"
                >
                  {pill.color &&
                    (pill.traitType === 'flavor' ? (
                      <FlavorIcon
                        flavor={pill.value}
                        color={pill.color}
                        className="h-3.5 w-3.5 shrink-0"
                      />
                    ) : pill.traitType === 'effects' ? (
                      <EffectIcon
                        effect={pill.value}
                        color={pill.color}
                        className="h-3.5 w-3.5 shrink-0"
                      />
                    ) : (
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: pill.color }}
                      />
                    ))}
                  <span>{pill.label}</span>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
      </div>

      {/* Results dock beside the finder once the user has engaged. They stay
          put through a reset so the layout does not snap back to centered. */}
      <div
        aria-live="polite"
        className={`w-full min-w-0 transition-[margin] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none lg:w-auto lg:flex-1 ${
          isDocked ? 'mt-6 lg:mt-0 lg:ml-6' : 'mt-0 lg:ml-0'
        }`}
      >
        <AnimatePresence initial={false}>
          {isDocked && (
            <motion.div
              key="match-results-panel"
              initial={prefersReducedMotion ? false : { opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, x: 8 }}
              transition={{ duration: 0.3, delay: prefersReducedMotion ? 0 : 0.12, ease: [0.22, 1, 0.36, 1] }}
            >
              <MatchResultsPanel
                matches={matches}
                total={total}
                loading={loadingMatches}
                onLoadMore={loadMore}
                criteria={criteria}
                reference={reference}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
