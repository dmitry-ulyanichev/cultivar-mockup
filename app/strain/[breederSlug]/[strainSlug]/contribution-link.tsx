import { Suspense, type ReactNode } from 'react';
import Link from 'next/link';
import { getAuthUser } from '@/lib/auth';

/**
 * Contribution link used by the profile's "add media", "share grow data", and
 * "rate & review" actions.
 *
 * Mirrors the mockup's review flow: signed-in members go straight to the
 * on-page review form, while signed-out visitors are routed through account
 * registration first. The auth read stays inside its own Suspense boundary so
 * the public profile itself can remain static; signed-out is also the
 * pre-hydration fallback.
 */

interface Props {
  className?: string;
  children: ReactNode;
}

function SignedOutLink({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href="/auth/register" className={className}>
      {children}
    </Link>
  );
}

async function ResolvedContributionLink({ className, children }: Props) {
  const user = await getAuthUser();

  if (!user) {
    return <SignedOutLink className={className}>{children}</SignedOutLink>;
  }

  return (
    <a href="#write-review" className={className}>
      {children}
    </a>
  );
}

export function ContributionLink(props: Props) {
  return (
    <Suspense
      fallback={
        <SignedOutLink className={props.className}>
          {props.children}
        </SignedOutLink>
      }
    >
      <ResolvedContributionLink {...props} />
    </Suspense>
  );
}
