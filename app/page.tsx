import { Suspense } from 'react';
import { ModuleSkeleton } from './finder/module-skeleton';
import { ConversationalFinder } from './finder/conversational-finder';
import { StrainViewTracker } from '@/components/strain-view-tracker';

/**
 * Home.
 *
 * For a guest with no history, home *is* the strain finder: one centered
 * module, no catalog lists or recommendations. Once we have learned something
 * about the visitor's preferences from prior behavior, a returning visit may
 * add personalized recommendations below or beside this module. That part is
 * deliberately not built yet.
 *
 * The finder is mounted from the same client component as `/finder` with empty
 * initial state, so there is no URL state to read and nothing request-specific
 * to suspend on.
 */

export default function HomePage() {
  return (
    <main className="mx-auto w-full max-w-[1360px] px-6 py-10 sm:py-14">
      {/* Count a home visit as a discovery surface, not a view of one strain. */}
      <StrainViewTracker source="home" />

      <Suspense fallback={<ModuleSkeleton />}>
        <ConversationalFinder
          initialCriteria={[]}
          initialReferenceId={null}
          initialReference={null}
          initialMatches={{ matches: [], total: 0, reference: null }}
        />
      </Suspense>
    </main>
  );
}
