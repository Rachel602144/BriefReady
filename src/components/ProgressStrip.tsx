import { possibleProjects, verdict } from '@/lib/brief/buildBrief';
import type { BriefChanges } from '@/lib/brief/changes';
import type { Review } from '@/lib/review/types';

/** Stays in view while the person answers questions, so they can watch the possible projects shrink. */
export function ProgressStrip({ review, changes }: { review: Review; changes: BriefChanges }) {
  const { count } = possibleProjects(review, changes);
  const { critical, important } = verdict(review, changes);
  const waitingFor = critical > 0 ? `${critical} critical still open` : important > 0 ? `${important} important still open` : 'Ready to price';
  return (
    <div className="flex items-center gap-4 rounded-xl border border-line bg-white px-4 py-2.5 max-lg:rounded-none max-lg:border-x-0 max-lg:border-b-0">
      <span key={count} className="font-display just-counted min-w-14 text-3xl tabular-nums" data-testid="project-count">{count}</span>
      <p className="text-[0.9375rem] leading-snug" role="status">
        <span className="font-semibold">{count === 1 ? 'project fits what you know' : 'possible projects still fit'}</span>
        <span className="block text-soft">{waitingFor}</span>
      </p>
    </div>
  );
}
