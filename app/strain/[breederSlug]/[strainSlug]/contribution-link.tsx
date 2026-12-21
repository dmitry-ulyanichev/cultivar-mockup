import { Suspense, type ReactNode } from 'react';
import Link from 'next/link';
import type { Route } from 'next';
import { getAuthUser } from '@/lib/auth';
import { authPath } from '@/lib/auth-next';

/**
 * Contribution link used by the profile's "add media", "share grow data", and
 * "rate & review" actions.
 *
 * Signed-in members go to the dedicated leave-a-review page for this strain;
 * signed-out visitors are sent through registration with that same review
 * page as the return destination. The auth read stays inside its own Suspense
 * boundary so the public profile itself can remain static.
 */

interface Props {
  className?: string;
  children: ReactNode;
  /** Signed-in destination, normally this strain's review page. */
  nextPath: Route;
}

function SignedOutLink({
  className,
  children,
  nextPath,
}: {
  className?: string;
  children: ReactNode;
  nextPath: Route;
}) {
  return (
    <Link href={authPath('register', nextPath)} className={className}>
      {children}
    </Link>
  );
}

async function ResolvedContributionLink({
  className,
  children,
  nextPath,
}: Props) {
  const user = await getAuthUser();

  if (!user) {
    return (
      <SignedOutLink className={className} nextPath={nextPath}>
        {children}
      </SignedOutLink>
    );
  }

  return (
    <Link href={nextPath} className={className}>
      {children}
    </Link>
  );
}

export function ContributionLink(props: Props) {
  return (
    <Suspense
      fallback={
        <SignedOutLink className={props.className} nextPath={props.nextPath}>
          {props.children}
        </SignedOutLink>
      }
    >
      <ResolvedContributionLink {...props} />
    </Suspense>
  );
}
