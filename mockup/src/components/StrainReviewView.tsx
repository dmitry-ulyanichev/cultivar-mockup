import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Film,
  Lock,
  MailCheck,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import {
  ALL_EFFECT_KEYS,
  FLAVOR_COLORS,
  FLAVOR_ORDER,
} from '../data/strains';
import { SAMPLE_UPLOAD_MEDIA } from '../data/reviews';
import {
  sampleSpectrumColor,
  SPECTRUM_BALANCED,
  SPECTRUM_INDICA,
  SPECTRUM_SATIVA,
} from './charts/SativaIndicaRidgeChart';
import {
  CultivationEnvironment,
  EaseRating,
  EffectKey,
  FlavorKey,
  MockUser,
  OdorRating,
  ReviewMediaItem,
  ReviewStructuredData,
  Strain,
  StrainReview,
} from '../types/strain';

interface StrainReviewViewProps {
  strain: Strain;
  currentUser: MockUser | null;
  focusSection?: 'media' | 'rating' | 'data';
  onSignIn: (user: MockUser) => void;
  onSubmitReview: (review: StrainReview) => void;
  onBack: () => void;
  isMobileLayout?: boolean;
}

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

function formatIndicaBalance(indicaPercent: number): string {
  const sativa = 100 - indicaPercent;
  if (indicaPercent > 50) {
    return `${indicaPercent}% Indica · ${sativa}% Sativa`;
  }
  return `${sativa}% Sativa · ${indicaPercent}% Indica`;
}

/** Fast, calm typewriter prompt matching ConversationalFinder */
const DialogPromptText: React.FC<{ text: string }> = ({ text }) => {
  const prefersReducedMotion = useReducedMotion();
  const [displayed, setDisplayed] = useState(prefersReducedMotion ? text : '');

  useEffect(() => {
    if (prefersReducedMotion) {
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
  }, [text, prefersReducedMotion]);

  return (
    <p className="text-sm sm:text-[15px] font-medium text-[#F3F5F8] leading-snug min-h-[1.5em]">
      {displayed}
    </p>
  );
};

export const StrainReviewView: React.FC<StrainReviewViewProps> = ({
  strain,
  currentUser,
  focusSection,
  onSignIn,
  onSubmitReview,
  onBack,
  isMobileLayout = false,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const isAutoflower = strain.seedType === 'Autoflower';

  // --- Auth Gate State (when guest visits review page) ---
  const [authTab, setAuthTab] = useState<'register' | 'signin'>('register');
  const [authStep, setAuthStep] = useState<'form' | 'verify'>('form');
  const [handleInput, setHandleInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [pledgeChecked, setPledgeChecked] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  // --- Core Always-Visible Review Fields ---
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [reviewText, setReviewText] = useState('');
  const [attachedMedia, setAttachedMedia] = useState<ReviewMediaItem[]>([]);
  const [sampleMediaIdx, setSampleMediaIdx] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dataSectionRef = useRef<HTMLDivElement>(null);

  // --- Conversational Structured Data Dialog State ---
  // 'intro' asks whether user wants to share structured data or skip for now;
  // 'active' runs step-by-step; 'skipped' collapses to a subtle re-openable bar; 'done' shows summary
  const [dialogPhase, setDialogPhase] = useState<
    'intro' | 'active' | 'skipped' | 'done'
  >(focusSection === 'data' ? 'active' : 'intro');
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);
  const [editingStep, setEditingStep] = useState<DialogStepKey | null>(null);
  const [didNotGrow, setDidNotGrow] = useState(false);
  const [skippedSteps, setSkippedSteps] = useState<DialogStepKey[]>([]);

  const [structured, setStructured] = useState<ReviewStructuredData>({});
  // Draft state for numeric / slider steps while user adjusts before continuing
  const [draftIndica, setDraftIndica] = useState<number>(
    100 - strain.sativaRatio
  );
  const [draftDuration, setDraftDuration] = useState<string>('');
  const [draftYield, setDraftYield] = useState<string>('');
  const [draftHeight, setDraftHeight] = useState<string>('');

  // --- Submission State ---
  const [submittedReview, setSubmittedReview] = useState<StrainReview | null>(
    null
  );
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser && focusSection === 'data' && dataSectionRef.current) {
      dataSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [currentUser, focusSection]);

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

  // --- Auth Gate Handlers ---
  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanHandle = handleInput.trim().replace(/^@/, '');
    const cleanEmail = emailInput.trim();
    if (cleanHandle.length < 3) {
      setAuthError('Choose a grower handle with at least 3 characters.');
      return;
    }
    if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setAuthError('Enter a valid email address for verification.');
      return;
    }
    if (passwordInput.length < 8) {
      setAuthError('Password must be at least 8 characters.');
      return;
    }
    if (!pledgeChecked) {
      setAuthError(
        'Please confirm that your review reflects personal experience.'
      );
      return;
    }
    setAuthError(null);
    setAuthStep('verify');
  };

  const handleVerifyCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (verificationCode.trim().length < 6) {
      setAuthError('Enter the 6-digit verification code sent to your email.');
      return;
    }
    setAuthError(null);
    const cleanHandle = handleInput.trim().replace(/^@/, '') || 'grower_member';
    onSignIn({
      handle: cleanHandle,
      email: emailInput.trim() || 'member@cultivar.example',
      verified: true,
    });
  };

  const handleSignInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = emailInput.trim();
    if (!cleanEmail.includes('@') || passwordInput.length < 4) {
      setAuthError('Enter your registered email and password to sign in.');
      return;
    }
    const derivedHandle =
      cleanEmail.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '_') || 'member';
    setAuthError(null);
    onSignIn({
      handle: derivedHandle,
      email: cleanEmail,
      verified: true,
    });
  };

  // --- Media Attachment Handlers ---
  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0 || !currentUser) return;

    const today = 'Just now';
    const nextItems: ReviewMediaItem[] = files.slice(0, 6 - attachedMedia.length).map(
      (file, idx) => {
        const isVideo = file.type.startsWith('video/');
        const objectUrl = URL.createObjectURL(file);
        return {
          id: `upload-${Date.now()}-${idx}`,
          type: isVideo ? 'video' : 'photo',
          url: objectUrl,
          caption: file.name.replace(/\.[^/.]+$/, ''),
          stage: isVideo ? 'Uploaded clip' : 'Uploaded photo',
          authorHandle: currentUser.handle,
          createdAt: today,
        };
      }
    );

    setAttachedMedia((prev) => [...prev, ...nextItems].slice(0, 6));
    e.target.value = '';
  };

  const handleAddSamplePhoto = () => {
    if (!currentUser || attachedMedia.length >= 6) return;
    const sample =
      SAMPLE_UPLOAD_MEDIA[sampleMediaIdx % SAMPLE_UPLOAD_MEDIA.length];
    setSampleMediaIdx((i) => i + 1);
    setAttachedMedia((prev) => [
      ...prev,
      {
        id: `sample-${Date.now()}-${prev.length}`,
        type: 'photo',
        url: sample.url,
        caption: sample.label,
        stage: sample.stage,
        authorHandle: currentUser.handle,
        createdAt: 'Just now',
      },
    ]);
  };

  const handleRemoveMedia = (id: string) => {
    setAttachedMedia((prev) => prev.filter((m) => m.id !== id));
  };

  // --- Conversational Dialog Navigation ---
  const markStepSkipped = (key: DialogStepKey) => {
    setSkippedSteps((prev) => (prev.includes(key) ? prev : [...prev, key]));
  };

  const unmarkStepSkipped = (key: DialogStepKey) => {
    setSkippedSteps((prev) => prev.filter((k) => k !== key));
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
        const cleaned = prev.filter((k) => !GROW_ONLY_STEPS.includes(k));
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
    if (hasValue) {
      unmarkStepSkipped(key);
    } else {
      markStepSkipped(key);
    }

    if (key === 'environment' && hasValue) {
      setDidNotGrow(false);
      const anyGrowVisited = GROW_ONLY_STEPS.some(
        (gKey) =>
          structured[gKey] !== undefined || skippedSteps.includes(gKey)
      );
      if (editingStep === 'environment') {
        setEditingStep(null);
        if (!anyGrowVisited) {
          setActiveStepIdx(DIALOG_STEPS.indexOf('ease'));
          setDialogPhase('active');
        }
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
      setDraftIndica(structured.indicaPercent ?? 100 - strain.sativaRatio);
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

  const toggleFlavor = (flavor: FlavorKey) => {
    setStructured((prev) => {
      const current = prev.flavors ?? [];
      if (current.includes(flavor)) {
        const next = current.filter((f) => f !== flavor);
        return { ...prev, flavors: next.length > 0 ? next : undefined };
      }
      if (current.length >= 3) return prev;
      return { ...prev, flavors: [...current, flavor] };
    });
  };

  const toggleEffect = (effect: EffectKey) => {
    setStructured((prev) => {
      const current = prev.effects ?? [];
      if (current.includes(effect)) {
        const next = current.filter((e) => e !== effect);
        return { ...prev, effects: next.length > 0 ? next : undefined };
      }
      if (current.length >= 3) return prev;
      return { ...prev, effects: [...current, effect] };
    });
  };

  // --- Final Review Submission ---
  const handleFinalSubmit = () => {
    if (!currentUser) return;
    if (rating < 1) {
      setSubmitError('Select a 1 to 5 star rating before submitting.');
      return;
    }
    setSubmitError(null);

    const newReview: StrainReview = {
      id: `rev-user-${Date.now()}`,
      strainId: strain.id,
      authorHandle: currentUser.handle,
      authorSince: 'Verified member',
      createdAt: 'Just now',
      rating,
      text: reviewText.trim(),
      media: attachedMedia,
      structured,
      status: 'pending',
    };

    onSubmitReview(newReview);
    setSubmittedReview(newReview);
  };

  // Build ordered summary cards (answered + skipped) preserving canonical step numbers (1..9)
  const summaryCards = useMemo(() => {
    const stepMeta: Record<
      DialogStepKey,
      { label: string; value: string | null }
    > = {
      flavors: {
        label: 'Most cherished flavors',
        value:
          structured.flavors && structured.flavors.length > 0
            ? structured.flavors.join(', ')
            : null,
      },
      effects: {
        label: 'Most cherished effects',
        value:
          structured.effects && structured.effects.length > 0
            ? structured.effects.join(', ')
            : null,
      },
      indicaPercent: {
        label: 'Sativa/Indica balance',
        value:
          typeof structured.indicaPercent === 'number'
            ? formatIndicaBalance(structured.indicaPercent)
            : null,
      },
      environment: {
        label: didNotGrow ? 'Cultivation data' : 'Cultivation setting',
        value: structured.environment ?? null,
      },
      ease: {
        label: 'Ease of growing',
        value: structured.ease ?? null,
      },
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

  // =========================================================================
  // VIEW A: ACCOUNT-REQUIRED GATE (Intentional Anti-Spam Friction)
  // =========================================================================
  if (!currentUser) {
    return (
      <div className="flex flex-col gap-5 max-w-[560px] mx-auto w-full">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#969FA9] hover:text-[#F3F5F8] w-fit transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400 rounded"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to {strain.name}</span>
        </button>

        <section className="rounded-xl bg-[#15181D] border border-white/[0.08] p-5 sm:p-6 flex flex-col gap-5">
          <div className="flex items-start gap-3">
            <div
              aria-hidden="true"
              className="w-9 h-9 rounded-lg bg-[#1C2026] border border-white/[0.08] flex items-center justify-center text-emerald-300 shrink-0 mt-0.5"
            >
              <Lock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#F3F5F8] tracking-tight">
                Sign in to review {strain.name}
              </h1>
              <p className="text-xs sm:text-sm text-[#969FA9] leading-relaxed mt-1">
                Only registered members with a verified email can submit reviews,
                media, and strain data. This extra step protects Cultivar&apos;s
                charts from spam and drive-by ratings.
              </p>
            </div>
          </div>

          {/* Segmented Create Account / Sign In Switch */}
          <div
            role="tablist"
            aria-label="Account access"
            className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0D0F12] border border-white/[0.08]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'register'}
              onClick={() => {
                setAuthTab('register');
                setAuthStep('form');
                setAuthError(null);
              }}
              className={`py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400 ${
                authTab === 'register'
                  ? 'bg-[#1F242C] text-[#F3F5F8]'
                  : 'text-[#8B95A1] hover:text-[#D8DEE6]'
              }`}
            >
              Create account
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'signin'}
              onClick={() => {
                setAuthTab('signin');
                setAuthError(null);
              }}
              className={`py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400 ${
                authTab === 'signin'
                  ? 'bg-[#1F242C] text-[#F3F5F8]'
                  : 'text-[#8B95A1] hover:text-[#D8DEE6]'
              }`}
            >
              Sign in
            </button>
          </div>

          {authTab === 'register' && authStep === 'form' && (
            <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="reg-handle"
                  className="text-xs font-medium text-[#C6CDD6]"
                >
                  Nickname
                </label>
                <input
                  id="reg-handle"
                  type="text"
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  placeholder="e.g. north_tent"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0D0F12] border border-white/12 text-sm text-[#F3F5F8] placeholder:text-[#66707B] focus:outline-none focus:border-emerald-400/80 focus:ring-1 focus:ring-emerald-400/50"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="reg-email"
                  className="text-xs font-medium text-[#C6CDD6]"
                >
                  Email address{' '}
                  <span className="text-[#7D8793] font-normal">
                    (verification required)
                  </span>
                </label>
                <input
                  id="reg-email"
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0D0F12] border border-white/12 text-sm text-[#F3F5F8] placeholder:text-[#66707B] focus:outline-none focus:border-emerald-400/80 focus:ring-1 focus:ring-emerald-400/50"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="reg-pass"
                  className="text-xs font-medium text-[#C6CDD6]"
                >
                  Password{' '}
                  <span className="text-[#7D8793] font-normal">
                    (8+ characters)
                  </span>
                </label>
                <input
                  id="reg-pass"
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Create a strong password"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0D0F12] border border-white/12 text-sm text-[#F3F5F8] placeholder:text-[#66707B] focus:outline-none focus:border-emerald-400/80 focus:ring-1 focus:ring-emerald-400/50"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[#A5AEB9] leading-relaxed cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={pledgeChecked}
                  onChange={(e) => setPledgeChecked(e.target.checked)}
                  className="mt-0.5 rounded border-white/25 bg-[#0D0F12] text-emerald-400 focus:ring-emerald-400"
                />
                <span>
                  I confirm that I have personally consumed and/or grown{' '}
                  {strain.name} and understand that reviews are screened before
                  publication.
                </span>
              </label>

              {authError && (
                <p className="text-xs text-rose-300" role="alert">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#0B1410] text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
              >
                Continue to email verification
              </button>
            </form>
          )}

          {authTab === 'register' && authStep === 'verify' && (
            <form onSubmit={handleVerifyCode} className="flex flex-col gap-4">
              <div className="rounded-lg bg-[#111418] border border-white/[0.08] p-3.5 flex items-start gap-3">
                <MailCheck className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                <div className="text-xs text-[#A5AEB9] leading-relaxed">
                  We sent a 6-digit verification code to{' '}
                  <span className="text-[#F3F5F8] font-medium">
                    {emailInput}
                  </span>
                  . Confirming your email helps prevent automated spam accounts.
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="verify-code"
                    className="text-xs font-medium text-[#C6CDD6]"
                  >
                    6-digit verification code
                  </label>
                  <button
                    type="button"
                    onClick={() => setVerificationCode('482910')}
                    className="text-xs text-emerald-300 hover:text-emerald-200 transition-colors"
                  >
                    Fill mockup code
                  </button>
                </div>
                <input
                  id="verify-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value)}
                  placeholder="482910"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0D0F12] border border-white/12 font-mono text-base tracking-[0.25em] tabular-nums text-[#F3F5F8] placeholder:text-[#555F6B] focus:outline-none focus:border-emerald-400/80 focus:ring-1 focus:ring-emerald-400/50"
                />
              </div>

              {authError && (
                <p className="text-xs text-rose-300" role="alert">
                  {authError}
                </p>
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setAuthStep('form')}
                  className="px-4 min-h-[44px] rounded-lg bg-[#1C2026] hover:bg-[#252B34] border border-white/10 text-xs font-medium text-[#D8DEE6] transition-colors"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] px-4 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#0B1410] text-sm font-semibold transition-colors"
                >
                  Verify &amp; write review
                </button>
              </div>
            </form>
          )}

          {authTab === 'signin' && (
            <form onSubmit={handleSignInSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="signin-email"
                  className="text-xs font-medium text-[#C6CDD6]"
                >
                  Email address
                </label>
                <input
                  id="signin-email"
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0D0F12] border border-white/12 text-sm text-[#F3F5F8] placeholder:text-[#66707B] focus:outline-none focus:border-emerald-400/80 focus:ring-1 focus:ring-emerald-400/50"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="signin-pass"
                  className="text-xs font-medium text-[#C6CDD6]"
                >
                  Password
                </label>
                <input
                  id="signin-pass"
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Your password"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0D0F12] border border-white/12 text-sm text-[#F3F5F8] placeholder:text-[#66707B] focus:outline-none focus:border-emerald-400/80 focus:ring-1 focus:ring-emerald-400/50"
                />
              </div>

              {authError && (
                <p className="text-xs text-rose-300" role="alert">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#0B1410] text-sm font-semibold transition-colors"
              >
                Sign in
              </button>
            </form>
          )}

          {/* Subtle Mockup Shortcut for Reviewers/Developers */}
          <div className="pt-3 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2 text-xs text-[#858F9B]">
            <span>Previewing the mockup?</span>
            <button
              type="button"
              onClick={() =>
                onSignIn({
                  handle: 'north_tent',
                  email: 'north_tent@cultivar.example',
                  verified: true,
                })
              }
              className="font-medium text-emerald-300 hover:text-emerald-200 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400 rounded"
            >
              Sign in as verified demo member (@north_tent)
            </button>
          </div>
        </section>
      </div>
    );
  }

  // =========================================================================
  // VIEW B: POST-SUBMISSION CONFIRMATION RECEIPT
  // =========================================================================
  if (submittedReview) {
    return (
      <div className="flex flex-col gap-5 max-w-[640px] mx-auto w-full">
        <section className="rounded-xl bg-[#15181D] border border-white/[0.08] p-6 sm:p-7 flex flex-col gap-5">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-emerald-400/12 border border-emerald-400/25 flex items-center justify-center text-emerald-300 shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#F3F5F8]">
                Thanks — your review is queued for moderation
              </h1>
              <p className="text-sm text-[#A5AEB9] leading-relaxed mt-1.5">
                We received your feedback for{' '}
                <span className="text-[#F3F5F8] font-medium">
                  {strain.name}
                </span>
                . Before publishing, our automated AI check and moderation
                review verify that entries are authentic and free of spam. Once
                approved, your review and data will appear publicly and
                update the strain&apos;s charts.
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-[#111418] border border-white/[0.07] p-4 grid grid-cols-3 gap-4 text-xs">
            <div>
              <span className="text-[#858F9B] block">Rating</span>
              <span className="font-mono text-sm font-semibold tabular-nums text-emerald-300 mt-0.5 inline-flex items-center gap-1">
                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                {submittedReview.rating.toFixed(1)}/5
              </span>
            </div>
            <div>
              <span className="text-[#858F9B] block">Media attached</span>
              <span className="font-mono text-sm font-semibold tabular-nums text-[#F3F5F8] mt-0.5 block">
                {submittedReview.media.length}{' '}
                {submittedReview.media.length === 1 ? 'item' : 'items'}
              </span>
            </div>
            <div>
              <span className="text-[#858F9B] block">Data points</span>
              <span className="font-mono text-sm font-semibold tabular-nums text-[#F3F5F8] mt-0.5 block">
                {sharedMetricsCount} / 9
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs text-[#858F9B]">
              You can view your pending submission on the strain page.
            </span>
            <button
              type="button"
              onClick={onBack}
              className="px-5 min-h-[42px] rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#0B1410] text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            >
              Return to {strain.name}
            </button>
          </div>
        </section>
      </div>
    );
  }

  // =========================================================================
  // VIEW C: STRAIN REVIEW COMPOSER (Always-Visible Top + Conversational Dialog)
  // =========================================================================
  const displayedRating = hoverRating || rating;

  return (
    <div className="flex flex-col gap-6 max-w-[740px] mx-auto w-full">
      {/* Top Back & Member Context */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#969FA9] hover:text-[#F3F5F8] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400 rounded"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to {strain.name}</span>
        </button>

        <span className="text-xs text-[#858F9B]">
          Posting as{' '}
          <span className="text-[#D8DEE6] font-medium">
            @{currentUser.handle}
          </span>
          <span aria-hidden="true"> · </span>
          <span className="text-emerald-300">Verified account</span>
        </span>
      </div>

      {/* Strain Review Heading */}
      <div>
        <h1
          className={`font-display font-semibold text-[#F3F5F8] tracking-tight ${
            isMobileLayout ? 'text-2xl' : 'text-2xl sm:text-3xl'
          }`}
        >
          Review {strain.name}
        </h1>
        <p className="text-xs sm:text-sm text-[#969FA9] mt-1">
          {strain.breederName}
          <span aria-hidden="true"> · </span>
          <span>{strain.seedType}</span>
          <span aria-hidden="true"> · </span>
          <span>Share real smoke and cultivation notes</span>
        </p>
      </div>

      {/* ================================================================= */}
      {/* CARD 1: ALWAYS-VISIBLE CORE FIELDS (Stars, Media, Review Text)    */}
      {/* ================================================================= */}
      <section className="rounded-xl bg-[#15181D] border border-white/[0.08] p-5 sm:p-6 flex flex-col gap-6">
        {/* 1. Star Rating */}
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold text-[#F3F5F8]">
              Overall rating
            </span>
            <span className="text-xs text-[#969FA9]">
              {displayedRating > 0 ? (
                <span className="font-medium text-emerald-300">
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
                  className="w-11 h-11 rounded-lg bg-[#0D0F12] border border-white/[0.08] hover:border-white/20 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <Star
                    className={`w-5 h-5 transition-colors ${
                      active
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-[#555F6B]'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Add Photos & Video */}
        <div className="flex flex-col gap-3 pt-5 border-t border-white/[0.07]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-sm font-semibold text-[#F3F5F8] block">
                Photos &amp; video
              </span>
              <span className="text-xs text-[#8B95A1]">
                Optional · Up to 6 media files
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={attachedMedia.length >= 6}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1C2026] hover:bg-[#252B34] disabled:opacity-45 border border-white/12 text-xs font-medium text-[#ECEFF4] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  isMobileLayout ? 'min-h-[44px]' : 'min-h-[38px]'
                }`}
              >
                <Camera className="w-3.5 h-3.5 text-emerald-300" />
                <span>Add media</span>
              </button>

              <button
                type="button"
                onClick={handleAddSamplePhoto}
                disabled={attachedMedia.length >= 6}
                className="text-xs text-[#8B95A1] hover:text-emerald-300 disabled:opacity-40 transition-colors whitespace-nowrap px-1.5 py-1 rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400"
              >
                + Sample photo
              </button>
            </div>
          </div>

          {attachedMedia.length > 0 && (
            <div className="flex flex-wrap gap-2.5">
              {attachedMedia.map((item) => (
                <div
                  key={item.id}
                  className="relative w-28 h-[84px] rounded-lg overflow-hidden bg-[#0D0F12] border border-white/12"
                >
                  {item.type === 'video' ? (
                    <video
                      src={item.url}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={item.url}
                      alt={item.caption ?? 'Attached photo'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                  {item.type === 'video' && (
                    <span className="absolute bottom-1 left-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-[#F3F5F8]">
                      <Film className="w-2.5 h-2.5" />
                      Video
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemoveMedia(item.id)}
                    aria-label="Remove media"
                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/75 text-[#F3F5F8] hover:bg-rose-500 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 3. Written Review */}
        <div className="flex flex-col gap-2 pt-5 border-t border-white/[0.07]">
          <div className="flex items-baseline justify-between gap-2">
            <label
              htmlFor="strain-review-text"
              className="text-sm font-semibold text-[#F3F5F8]"
            >
              Your review
            </label>
            <span className="font-mono text-xs tabular-nums text-[#7D8793]">
              {reviewText.trim().length} chars
            </span>
          </div>

          <textarea
            id="strain-review-text"
            rows={4}
            value={reviewText}
            onChange={(e) => setReviewText(e.target.value)}
            placeholder={`Share your experience with ${strain.name}. Notes on effects, aroma, potency, best consumption time, and grow patterns help other users most...`}
            className="w-full px-3.5 py-3 rounded-lg bg-[#0D0F12] border border-white/12 text-sm text-[#F3F5F8] placeholder:text-[#66707B] leading-relaxed focus:outline-none focus:border-emerald-400/80 focus:ring-1 focus:ring-emerald-400/50 resize-y"
          />
        </div>
      </section>

      {/* ================================================================= */}
      {/* CARD 2: CONVERSATIONAL STRUCTURED DATA DIALOG (9 Chart Metrics)   */}
      {/* ================================================================= */}
      <section
        ref={dataSectionRef}
        aria-label="Structured smoke and grow data dialog"
        className="rounded-xl bg-[#15181D] border border-white/[0.08] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-semibold text-[#F3F5F8]">
              Smoke &amp; Cultivation Data
            </h2>
            <p className="text-xs text-[#969FA9] mt-0.5">
              Optional
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-[#858F9B] shrink-0">
            {sharedMetricsCount} / 9 shared
          </span>
        </div>

        <div className="p-5 flex flex-col gap-4">
          {/* Compact 2-Row Summary Cards (Answered + Skipped, Side-by-Side) */}
          {summaryCards.length > 0 && (
            <ul
              className={`grid gap-2 pb-4 border-b border-white/[0.06] ${
                isMobileLayout
                  ? 'grid-cols-1'
                  : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'
              }`}
            >
              <AnimatePresence initial={false}>
                {summaryCards.map((card) => {
                  const isEditingThis = editingStep === card.key;
                  return (
                    <motion.li
                      key={card.key}
                      initial={
                        prefersReducedMotion ? false : { opacity: 0, y: -4 }
                      }
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.15 }}
                      className="min-w-0"
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => startEditingStep(card.key)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            startEditingStep(card.key);
                          }
                        }}
                        aria-label={`${card.stepNumber}. ${card.label}: ${card.value}. Click to ${
                          card.skipped ? 'answer' : 'edit'
                        }`}
                        className={`group h-full rounded-lg border px-3 py-2 cursor-pointer transition-colors flex flex-col justify-between gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                          isEditingThis
                            ? 'bg-emerald-400/[0.08] border-emerald-400/55'
                            : card.skipped
                              ? 'bg-[#111418] border-white/[0.06] hover:border-white/18 hover:bg-[#191D24]'
                              : 'bg-[#1C2026]/75 border-white/[0.07] hover:border-white/20 hover:bg-[#21262E]'
                        }`}
                      >
                        {/* Row 1: Number + Label + Optional Remove */}
                        <div className="flex items-center justify-between gap-1.5 min-w-0">
                          <div className="flex items-baseline gap-1.5 min-w-0">
                            <span className="font-mono text-[11px] text-[#7D8793] shrink-0 tabular-nums">
                              {card.stepNumber}.
                            </span>
                            <span
                              className={`text-xs font-medium truncate ${
                                card.skipped
                                  ? 'text-[#B4BCC6] group-hover:text-[#F3F5F8]'
                                  : 'text-[#E5EAF0]'
                              }`}
                            >
                              {card.label}
                            </span>
                          </div>

                          {!card.skipped && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                clearStructuredKey(card.key);
                              }}
                              aria-label={`Clear ${card.label}`}
                              className="p-0.5 text-[#7D8793] hover:text-rose-300 rounded transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {/* Row 2: Value or Skipped */}
                        <span
                          className={`text-xs truncate pl-[18px] ${
                            card.skipped
                              ? 'text-[#7D8793] group-hover:text-[#A5AEB9]'
                              : 'font-medium text-emerald-300'
                          }`}
                        >
                          {card.value}
                        </span>
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          )}

          {/* INTRO PROMPT: Ask if ready to share data or skip for now */}
          {dialogPhase === 'intro' && !editingStep && (
            <div className="flex flex-col gap-3.5">
              <DialogPromptText
                text={`Are you ready to share flavor, effect, and grow data for ${strain.name}, or would you rather skip this for now?`}
              />
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setDialogPhase('active')}
                  className={`px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#0B1410] text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 ${
                    isMobileLayout ? 'min-h-[44px]' : 'min-h-[38px]'
                  }`}
                >
                  Yes, share data
                </button>
                <button
                  type="button"
                  onClick={() => setDialogPhase('skipped')}
                  className={`px-4 py-2 rounded-lg bg-[#1C2026] hover:bg-[#252B34] border border-white/10 text-xs font-medium text-[#D8DEE6] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    isMobileLayout ? 'min-h-[44px]' : 'min-h-[38px]'
                  }`}
                >
                  Skip for now
                </button>
              </div>
            </div>
          )}

          {/* SKIPPED STATE: Quiet re-openable bar */}
          {dialogPhase === 'skipped' && !editingStep && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#969FA9]">
              <span>
                You have skipped this, but your rating, photos, and review are
                still ready to submit.
              </span>
              <button
                type="button"
                onClick={() => setDialogPhase('active')}
                className="font-medium text-emerald-300 hover:text-emerald-200 transition-colors whitespace-nowrap"
              >
                Add data
              </button>
            </div>
          )}

          {/* ACTIVE STEP-BY-STEP CONVERSATIONAL QUESTIONS */}
          {activeStepKey === 'flavors' && (
            <div className="flex flex-col gap-3.5">
              <DialogPromptText
                text={`Which flavors (up to 3) made ${strain.name} smoke stand out?`}
              />
              <div className="flex flex-wrap gap-2">
                {FLAVOR_ORDER.map((flavor) => {
                  const selected =
                    structured.flavors?.includes(flavor) ?? false;
                  const atMax =
                    (structured.flavors?.length ?? 0) >= 3 && !selected;
                  return (
                    <button
                      key={flavor}
                      type="button"
                      disabled={atMax}
                      onClick={() => toggleFlavor(flavor)}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                        isMobileLayout ? 'min-h-[40px]' : 'min-h-[34px]'
                      } ${
                        selected
                          ? 'bg-emerald-400/18 border-emerald-400 text-emerald-200'
                          : atMax
                            ? 'bg-[#16191F] border-white/[0.06] text-[#5C6672] cursor-not-allowed'
                            : 'bg-[#1C2026] border-white/10 text-[#D8DEE6] hover:border-white/25'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: FLAVOR_COLORS[flavor] }}
                      />
                      <span>{flavor}</span>
                      {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-xs text-[#858F9B] font-mono tabular-nums">
                  {structured.flavors?.length ?? 0} / 3 selected
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => skipStep('flavors')}
                    className="px-3.5 py-2 text-xs font-medium text-[#969FA9] hover:text-[#F3F5F8] transition-colors"
                  >
                    Skip
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      completeStep(
                        'flavors',
                        (structured.flavors?.length ?? 0) > 0
                      )
                    }
                    className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#0B1410] text-xs font-semibold transition-colors"
                  >
                    {editingStep ? 'Save' : 'Continue'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeStepKey === 'effects' && (
            <div className="flex flex-col gap-3.5">
              <DialogPromptText
                text="Which effects (up to 3) stood out most during your experience?"
              />
              <div className="flex flex-wrap gap-2">
                {ALL_EFFECT_KEYS.map((effect) => {
                  const selected =
                    structured.effects?.includes(effect) ?? false;
                  const atMax =
                    (structured.effects?.length ?? 0) >= 3 && !selected;
                  return (
                    <button
                      key={effect}
                      type="button"
                      disabled={atMax}
                      onClick={() => toggleEffect(effect)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                        isMobileLayout ? 'min-h-[40px]' : 'min-h-[34px]'
                      } ${
                        selected
                          ? 'bg-emerald-400/18 border-emerald-400 text-emerald-200'
                          : atMax
                            ? 'bg-[#16191F] border-white/[0.06] text-[#5C6672] cursor-not-allowed'
                            : 'bg-[#1C2026] border-white/10 text-[#D8DEE6] hover:border-white/25'
                      }`}
                    >
                      <span>{effect}</span>
                      {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-xs text-[#858F9B] font-mono tabular-nums">
                  {structured.effects?.length ?? 0} / 3 selected
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => skipStep('effects')}
                    className="px-3.5 py-2 text-xs font-medium text-[#969FA9] hover:text-[#F3F5F8] transition-colors"
                  >
                    Skip
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      completeStep(
                        'effects',
                        (structured.effects?.length ?? 0) > 0
                      )
                    }
                    className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#0B1410] text-xs font-semibold transition-colors"
                  >
                    {editingStep ? 'Save' : 'Continue'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeStepKey === 'indicaPercent' && (
            <div className="flex flex-col gap-4">
              <DialogPromptText
                text="How did the Sativa / Indica effects balance feel to you?"
              />
              {(() => {
                const activeColor = sampleSpectrumColor(draftIndica);
                return (
                  <div className="rounded-lg bg-[#0D0F12] border border-white/[0.08] p-4 flex flex-col gap-3.5">
                    <div
                      className="text-center font-mono text-sm font-semibold tabular-nums transition-colors duration-150"
                      style={{ color: activeColor }}
                    >
                      {formatIndicaBalance(draftIndica)}
                    </div>

                    <div className="relative h-7 flex items-center select-none">
                      {/* Spectrum Track (Sativa Gold -> Balanced Emerald -> Indica Indigo) */}
                      <div
                        aria-hidden="true"
                        className="w-full h-2.5 rounded-full border border-white/10 relative overflow-hidden"
                        style={{
                          background: `linear-gradient(90deg, ${SPECTRUM_SATIVA} 0%, ${SPECTRUM_BALANCED} 50%, ${SPECTRUM_INDICA} 100%)`,
                        }}
                      >
                        <div className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-1/2 bg-[#0D0F12]/55" />
                      </div>

                      {/* Accessible native range input overlay */}
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={draftIndica}
                        onChange={(e) => setDraftIndica(Number(e.target.value))}
                        aria-label="Perceived Sativa to Indica balance"
                        className="peer absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 m-0"
                      />

                      {/* Color-matched tactile thumb */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-[#F8FAFC] border-[3px] shadow-md transition-transform duration-100 peer-focus-visible:ring-2 peer-focus-visible:ring-white/80 peer-active:scale-110"
                        style={{
                          left: `calc(10px + (100% - 20px) * ${draftIndica / 100})`,
                          borderColor: activeColor,
                          boxShadow: `0 0 0 3px ${activeColor}33, 0 2px 6px rgba(0,0,0,0.55)`,
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs font-medium">
                      <span style={{ color: `${SPECTRUM_SATIVA}E6` }}>
                        Sativa
                      </span>
                      <span style={{ color: `${SPECTRUM_BALANCED}E6` }}>
                        Balanced
                      </span>
                      <span style={{ color: `${SPECTRUM_INDICA}F2` }}>
                        Indica
                      </span>
                    </div>
                  </div>
                );
              })()}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => skipStep('indicaPercent')}
                  className="px-3.5 py-2 text-xs font-medium text-[#969FA9] hover:text-[#F3F5F8] transition-colors"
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
                  className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#0B1410] text-xs font-semibold transition-colors"
                >
                  {editingStep ? 'Save' : 'Continue'}
                </button>
              </div>
            </div>
          )}

          {activeStepKey === 'environment' && (
            <div className="flex flex-col gap-3.5">
              <DialogPromptText
                text={`Did you cultivate ${strain.name} yourself? Choose your setup or skip the grow questions.`}
              />
              <div className="flex flex-wrap gap-2">
                {(
                  ['Indoor', 'Outdoor', 'Greenhouse'] as CultivationEnvironment[]
                ).map((env) => (
                  <button
                    key={env}
                    type="button"
                    onClick={() => {
                      setStructured((prev) => ({ ...prev, environment: env }));
                      completeStep('environment', true);
                    }}
                    className={`px-4 py-2 rounded-full text-xs font-medium border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                      isMobileLayout ? 'min-h-[42px]' : 'min-h-[36px]'
                    } ${
                      structured.environment === env
                        ? 'bg-emerald-400/18 border-emerald-400 text-emerald-200'
                        : 'bg-[#1C2026] border-white/10 text-[#ECEFF4] hover:border-white/25'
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
                  className="px-3 py-1.5 text-xs font-medium text-[#969FA9] hover:text-[#F3F5F8] transition-colors"
                >
                  Skip grow questions (I only smoked it)
                </button>
              </div>
            </div>
          )}

          {activeStepKey === 'ease' && (
            <div className="flex flex-col gap-3.5">
              <DialogPromptText
                text={`How easy was ${strain.name} to grow from your experience?`}
              />
              <div className="flex flex-wrap gap-2">
                {(['Easy', 'Medium', 'Hard'] as EaseRating[]).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => {
                      setStructured((prev) => ({ ...prev, ease: level }));
                      completeStep('ease', true);
                    }}
                    className={`px-4 py-2 rounded-full text-xs font-medium border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                      isMobileLayout ? 'min-h-[42px]' : 'min-h-[36px]'
                    } ${
                      structured.ease === level
                        ? 'bg-emerald-400/18 border-emerald-400 text-emerald-200'
                        : 'bg-[#1C2026] border-white/10 text-[#ECEFF4] hover:border-white/25'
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
                  className="px-3 py-1.5 text-xs font-medium text-[#969FA9] hover:text-[#F3F5F8] transition-colors"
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
                ).map((wks) => (
                  <button
                    key={wks}
                    type="button"
                    onClick={() => {
                      setDraftDuration(String(wks));
                      setStructured((prev) => ({
                        ...prev,
                        durationWeeks: wks,
                      }));
                      completeStep('durationWeeks', true);
                    }}
                    className={`px-3.5 py-2 rounded-full font-mono text-xs tabular-nums border transition-colors whitespace-nowrap ${
                      structured.durationWeeks === wks
                        ? 'bg-emerald-400/18 border-emerald-400 text-emerald-200'
                        : 'bg-[#1C2026] border-white/10 text-[#ECEFF4] hover:border-white/25'
                    }`}
                  >
                    {wks} wks
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  min={5}
                  max={24}
                  step={0.5}
                  value={draftDuration}
                  onChange={(e) => setDraftDuration(e.target.value)}
                  placeholder="Or enter exact weeks"
                  className="w-44 h-10 px-3 rounded-lg bg-[#0D0F12] border border-white/12 font-mono text-xs tabular-nums text-[#F3F5F8] placeholder:text-[#66707B] focus:outline-none focus:border-emerald-400/80"
                />
                <div className="flex-1" />
                <button
                  type="button"
                  onClick={() => skipStep('durationWeeks')}
                  className="px-3 py-2 text-xs font-medium text-[#969FA9] hover:text-[#F3F5F8]"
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
                  className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 text-[#0B1410] text-xs font-semibold transition-colors"
                >
                  {editingStep ? 'Save' : 'Continue'}
                </button>
              </div>
            </div>
          )}

          {activeStepKey === 'yieldGPlant' && (
            <div className="flex flex-col gap-3.5">
              <DialogPromptText
                text="Roughly what dry yield per plant did you harvest (in grams)?"
              />
              <div className="flex flex-wrap gap-2">
                {[40, 60, 80, 100, 140, 200].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setDraftYield(String(g));
                      setStructured((prev) => ({ ...prev, yieldGPlant: g }));
                      completeStep('yieldGPlant', true);
                    }}
                    className={`px-3.5 py-2 rounded-full font-mono text-xs tabular-nums border transition-colors whitespace-nowrap ${
                      structured.yieldGPlant === g
                        ? 'bg-emerald-400/18 border-emerald-400 text-emerald-200'
                        : 'bg-[#1C2026] border-white/10 text-[#ECEFF4] hover:border-white/25'
                    }`}
                  >
                    {g} g
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  min={5}
                  max={2500}
                  step={1}
                  value={draftYield}
                  onChange={(e) => setDraftYield(e.target.value)}
                  placeholder="Exact g/plant"
                  className="w-44 h-10 px-3 rounded-lg bg-[#0D0F12] border border-white/12 font-mono text-xs tabular-nums text-[#F3F5F8] placeholder:text-[#66707B] focus:outline-none focus:border-emerald-400/80"
                />
                <div className="flex-1" />
                <button
                  type="button"
                  onClick={() => skipStep('yieldGPlant')}
                  className="px-3 py-2 text-xs font-medium text-[#969FA9] hover:text-[#F3F5F8]"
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
                  className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 text-[#0B1410] text-xs font-semibold transition-colors"
                >
                  {editingStep ? 'Save' : 'Continue'}
                </button>
              </div>
            </div>
          )}

          {activeStepKey === 'heightCm' && (
            <div className="flex flex-col gap-3.5">
              <DialogPromptText
                text="How tall did the mature plant finish (in centimeters)?"
              />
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
                    className={`px-3.5 py-2 rounded-full font-mono text-xs tabular-nums border transition-colors whitespace-nowrap ${
                      structured.heightCm === cm
                        ? 'bg-emerald-400/18 border-emerald-400 text-emerald-200'
                        : 'bg-[#1C2026] border-white/10 text-[#ECEFF4] hover:border-white/25'
                    }`}
                  >
                    {cm} cm
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  min={20}
                  max={350}
                  step={1}
                  value={draftHeight}
                  onChange={(e) => setDraftHeight(e.target.value)}
                  placeholder="Exact height (cm)"
                  className="w-44 h-10 px-3 rounded-lg bg-[#0D0F12] border border-white/12 font-mono text-xs tabular-nums text-[#F3F5F8] placeholder:text-[#66707B] focus:outline-none focus:border-emerald-400/80"
                />
                <div className="flex-1" />
                <button
                  type="button"
                  onClick={() => skipStep('heightCm')}
                  className="px-3 py-2 text-xs font-medium text-[#969FA9] hover:text-[#F3F5F8]"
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
                  className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 text-[#0B1410] text-xs font-semibold transition-colors"
                >
                  {editingStep ? 'Save' : 'Continue'}
                </button>
              </div>
            </div>
          )}

          {activeStepKey === 'odor' && (
            <div className="flex flex-col gap-3.5">
              <DialogPromptText
                text="How strong was the odor compared to other strains?"
              />
              <div className="flex flex-wrap gap-2">
                {(['Weak', 'Medium', 'Strong'] as OdorRating[]).map(
                  (odor) => (
                    <button
                      key={odor}
                      type="button"
                      onClick={() => {
                        setStructured((prev) => ({ ...prev, odor }));
                        completeStep('odor', true);
                      }}
                      className={`px-4 py-2 rounded-full text-xs font-medium border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                        isMobileLayout ? 'min-h-[42px]' : 'min-h-[36px]'
                      } ${
                        structured.odor === odor
                          ? 'bg-emerald-400/18 border-emerald-400 text-emerald-200'
                          : 'bg-[#1C2026] border-white/10 text-[#ECEFF4] hover:border-white/25'
                      }`}
                    >
                      {odor}
                    </button>
                  )
                )}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => skipStep('odor')}
                  className="px-3 py-1.5 text-xs font-medium text-[#969FA9] hover:text-[#F3F5F8] transition-colors"
                >
                  Skip
                </button>
              </div>
            </div>
          )}

          {/* DIALOG DONE STATE */}
          {dialogPhase === 'done' && !editingStep && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#969FA9]">
              <span>
                {sharedMetricsCount > 0
                  ? `All set. Click any card above to edit or fill data.`
                  : 'Click any card above to add data, or submit your rating and review as is.'}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* ================================================================= */}
      {/* SAFEGUARD MODERATION NOTICE & SUBMIT BAR                          */}
      {/* ================================================================= */}
      <section className="rounded-xl bg-[#111418] border border-white/[0.08] p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck
            aria-hidden="true"
            className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5"
          />
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-[#F3F5F8]">
              Reviewed before being published
            </h3>
            <p className="text-xs text-[#969FA9] leading-relaxed mt-0.5">
              Every submission—text, media, and strain data—goes through
              automated AI quality checks and moderation before going live.
              Approved reviews appear on {strain.name}&apos;s profile and update
              community averages.
            </p>
          </div>
        </div>

        {submitError && (
          <p className="text-xs text-rose-300" role="alert">
            {submitError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
          <button
            type="button"
            onClick={onBack}
            className="px-4 min-h-[42px] rounded-lg text-xs font-medium text-[#969FA9] hover:text-[#F3F5F8] transition-colors"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleFinalSubmit}
            className={`px-5 min-h-[44px] rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 ${
              rating > 0
                ? 'bg-emerald-400 hover:bg-emerald-300 text-[#0B1410]'
                : 'bg-[#1F242C] text-[#7D8793] hover:text-[#B8C0CA]'
            }`}
          >
            Submit for review
          </button>
        </div>
      </section>
    </div>
  );
};
