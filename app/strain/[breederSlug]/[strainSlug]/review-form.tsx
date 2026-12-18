'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { submitReviewAction, type ReviewFormState } from './review-actions';

/**
 * Review form.
 *
 * Prefilled from the user's finder draft when one exists. The draft is a guess
 * collected while they were searching; this form is where they confirm or
 * change it, which is why nothing is written until they submit.
 */

const initial: ReviewFormState = { status: 'idle', message: null };

interface Props {
  breederSlug: string;
  strainSlug: string;
  strainName: string;
  /** Catalog traits for this strain, so the picker offers real keys. */
  traits: { traitKey: string; label: string }[];
  draft: {
    sativaPerceivedPct: number | null;
    likedTraits: string[];
  } | null;
  /** A rejected review to revise; its answers seed the form. */
  ownReview?: {
    rating: number | null;
    body: string | null;
    sativaPerceivedPct: number | null;
    likedTraits: string[];
  } | null;
}

export function ReviewForm({
  breederSlug,
  strainSlug,
  strainName,
  traits,
  draft,
  ownReview,
}: Props) {
  const [state, formAction, pending] = useActionState(
    submitReviewAction,
    initial
  );

  // A rejected review's own answers are the most specific source, then the
  // finder draft, then nothing.
  const [liked, setLiked] = useState<string[]>(
    ownReview?.likedTraits ?? draft?.likedTraits ?? []
  );
  // Sativa is the canonical direction everywhere else in the app, so the slider
  // speaks sativa. Opinions store `sativa_perceived_pct` directly; no
  // conversion happens between the UI and the column.
  const [sativa, setSativa] = useState<number>(
    ownReview?.sativaPerceivedPct ?? draft?.sativaPerceivedPct ?? 50
  );

  const toggle = (key: string) => {
    setLiked((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key]
    );
  };

  if (state.status === 'submitted') {
    return (
      <div className="rounded-xl border border-leaf-400/30 bg-leaf-400/10 p-6 text-sm text-leaf-200">
        <p>{state.message}</p>
        <Link href="/account" className="mt-2 inline-block text-xs text-leaf-300 hover:underline">
          Track it on your account page →
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <input type="hidden" name="breederSlug" value={breederSlug} />
      <input type="hidden" name="strainSlug" value={strainSlug} />
      {liked.map((key) => (
        <input key={key} type="hidden" name="likedTraits" value={key} />
      ))}

      <div>
        <p className="text-xs text-mist-400">Your rating</p>
        <div className="mt-2 flex items-center gap-3">
          <input
            type="range"
            name="rating"
            min="1"
            max="5"
            step="1"
            defaultValue={ownReview?.rating ?? ''}
            className="w-48 accent-leaf-400"
          />
          <span className="font-mono text-xs text-mist-500">1–5</span>
        </div>
      </div>

      <div>
        <p className="text-xs text-mist-400">
          Sativa balance you experienced
        </p>
        <div className="mt-2 flex items-center gap-3">
          <input
            type="range"
            name="sativaPerceivedPct"
            min="0"
            max="100"
            step="1"
            value={sativa}
            onChange={(event) => setSativa(Number(event.target.value))}
            className="w-64 accent-leaf-400"
          />
          <span className="font-mono text-xs tabular-nums text-mist-300">
            {sativa}% sativa
          </span>
        </div>
        <p className="mt-1 text-[11px] text-mist-600">
          {draft
            ? 'Carried over from your finder answers — adjust as needed.'
            : 'Not sure? Leave it where it looks closest.'}
        </p>
      </div>

      {traits.length > 0 && (
        <div>
          <p className="text-xs text-mist-400">
            What did you like about {strainName}?
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {traits.map((trait) => {
              const on = liked.includes(trait.traitKey);
              return (
                <button
                  key={trait.traitKey}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(trait.traitKey)}
                  className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                    on
                      ? 'border-leaf-400/60 bg-leaf-400/15 text-leaf-300'
                      : 'border-white/10 text-mist-400 hover:border-white/25 hover:text-mist-200'
                  }`}
                >
                  {trait.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <label className="flex flex-col gap-1.5 text-xs text-mist-400">
        Your review
        <textarea
          name="body"
          rows={5}
          defaultValue={ownReview?.body ?? ''}
          placeholder="How did it grow, smell, and feel?"
          className="w-full rounded-lg border border-white/10 bg-ink-950 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-600 focus:border-leaf-400/60 focus:outline-none"
        />
      </label>

      {state.message && (
        <p
          role="alert"
          className={
            state.status === 'rejected' ? 'text-sm text-amber-300' : 'text-sm text-red-400'
          }
        >
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="self-start rounded-lg bg-leaf-400 px-4 py-2.5 text-sm font-semibold text-ink-950 transition-colors hover:bg-leaf-300 disabled:opacity-60"
      >
        {pending
          ? 'Submitting…'
          : ownReview
            ? 'Resubmit review'
            : 'Submit review'}
      </button>
    </form>
  );
}
