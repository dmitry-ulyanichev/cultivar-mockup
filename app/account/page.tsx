import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getAuthUser } from '@/lib/auth';
import { authPath } from '@/lib/auth-next';
import {
  getAuthoredReviews,
  getNotifications,
  getPendingReviews,
} from '@/lib/account-read';
import { signOutAction } from '@/app/auth/actions';
import { strainPath } from '@/lib/strain-url';
import { approveAction, rejectAction } from './moderation-actions';

/**
 * Account overview.
 *
 * Two audiences on one page: every signed-in user sees their own submissions;
 * admins additionally see the approval queue. The split is by `isAdmin`, and the
 * actions re-check it server-side.
 */

export const metadata = { title: 'Account' };

const statusStyle: Record<string, string> = {
  approved: 'text-leaf-300',
  pending: 'text-amber-300',
  rejected: 'text-red-400',
  draft: 'text-mist-500',
  hidden: 'text-mist-500',
};

async function AccountContent() {
  const user = await getAuthUser();
  if (!user) redirect(authPath('login', '/account'));

  const [authored, pending, notifications] = await Promise.all([
    getAuthoredReviews(user),
    user.isAdmin ? getPendingReviews() : Promise.resolve([]),
    getNotifications(user),
  ]);

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-leaf-400">
            Signed in as
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">
            {user.handle}
          </h1>
        </div>
        <form action={signOutAction}>
          <button className="rounded-lg border border-white/10 px-4 py-2 text-sm text-mist-400 hover:text-mist-100">
            Sign out
          </button>
        </form>
      </header>

      <section className="mt-12">
        <h2 className="text-xs font-medium uppercase tracking-wider text-mist-500">
          Your reviews
        </h2>

        {authored.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-white/15 p-6 text-sm text-mist-500">
            You have not reviewed anything yet.{' '}
            <Link href="/finder" className="text-leaf-300 hover:underline">
              Find a strain
            </Link>
            .
          </p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {authored.map((review) => (
              <li
                key={review.id}
                className="rounded-xl border border-white/10 bg-ink-900 p-5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link
                    href={strainPath(review.breederSlug, review.strainSlug)}
                    className="text-sm font-medium text-mist-200 hover:text-leaf-300"
                  >
                    {review.strainName}
                  </Link>
                  <span
                    className={`font-mono text-[11px] uppercase tracking-wider ${
                      statusStyle[review.status] ?? 'text-mist-500'
                    }`}
                  >
                    {review.status}
                  </span>
                </div>
                {review.body && (
                  <p className="mt-2 line-clamp-3 text-sm text-mist-400">
                    {review.body}
                  </p>
                )}
                {review.status === 'rejected' && (
                  <p className="mt-2 text-xs text-red-400">
                    {review.rejectionReason ??
                      'This review was not accepted and is not visible to others.'}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {notifications.length > 0 && (
        <section className="mt-14">
          <h2 className="text-xs font-medium uppercase tracking-wider text-mist-500">
            Notifications
          </h2>
          <ul className="mt-4 flex flex-col gap-2">
            {notifications.map((note) => (
              <li
                key={note.id}
                className={`rounded-lg border px-4 py-3 text-sm ${
                  note.readAt
                    ? 'border-white/10 bg-ink-900 text-mist-400'
                    : 'border-leaf-400/25 bg-leaf-400/5 text-mist-200'
                }`}
              >
                {note.type === 'review_approved' && (
                  <span>Your review was approved and is now public.</span>
                )}
                {note.type === 'review_rejected' && (
                  <span>
                    Your review was not accepted.{' '}
                    <span className="text-red-400">
                      {String(note.payload.reason ?? '')}
                    </span>
                    {note.opinionId && (
                      <>
                        {' '}
                        <Link
                          href="/account"
                          className="text-leaf-300 hover:underline"
                        >
                          Revise it from your reviews above.
                        </Link>
                      </>
                    )}
                  </span>
                )}
                {note.type === 'review_awaiting_approval' && (
                  <span>A review is awaiting your approval.</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {user.isAdmin && (
        <section className="mt-14">
          <h2 className="text-xs font-medium uppercase tracking-wider text-mist-500">
            Awaiting approval
          </h2>

          {pending.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-white/15 p-6 text-sm text-mist-500">
              The queue is empty.
            </p>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {pending.map((review) => (
                <li
                  key={review.id}
                  className="rounded-xl border border-amber-300/25 bg-ink-900 p-5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm text-mist-300">
                      <span className="font-medium text-mist-100">
                        {review.handle}
                      </span>{' '}
                      on{' '}
                      <Link
                        href={strainPath(review.breederSlug, review.strainSlug)}
                        className="text-leaf-300 hover:underline"
                      >
                        {review.strainName}
                      </Link>
                    </span>
                    {review.rating !== null && (
                      <span className="font-mono text-xs text-leaf-300">
                        {review.rating.toFixed(1)} / 5
                      </span>
                    )}
                  </div>

                  {review.body && (
                    <p className="mt-3 whitespace-pre-line text-sm text-mist-300">
                      {review.body}
                    </p>
                  )}

                  {review.media.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {review.media.map((item) => (
                        <a
                          key={item.id}
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          title={item.caption ?? `Open ${item.type}`}
                          className="h-[72px] w-24 overflow-hidden rounded-lg border border-white/10 bg-ink-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400"
                        >
                          {item.type === 'video' ? (
                            <video
                              src={item.url}
                              muted
                              playsInline
                              preload="metadata"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <img
                              src={item.url}
                              alt={item.caption ?? 'Review photo'}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </a>
                      ))}
                    </div>
                  )}

                  <div className="mt-4 flex items-center gap-2">
                    <form action={approveAction}>
                      <input type="hidden" name="opinionId" value={review.id} />
                      <button className="rounded-lg bg-leaf-400 px-3 py-1.5 text-xs font-semibold text-ink-950 hover:bg-leaf-300">
                        Approve
                      </button>
                    </form>
                    <form action={rejectAction}>
                      <input type="hidden" name="opinionId" value={review.id} />
                      <button className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-mist-300 hover:text-red-400">
                        Reject
                      </button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

export default function AccountPage() {
  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-16">
      <Suspense
        fallback={<div className="h-64 animate-pulse rounded-xl bg-white/5" />}
      >
        <AccountContent />
      </Suspense>
    </main>
  );
}
