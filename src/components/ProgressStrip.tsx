import { possibleProjects, verdict } from '@/lib/brief/buildBrief';
import type { BriefChanges } from '@/lib/brief/changes';
import type { Review } from '@/lib/review/types';

/** On a phone the brief is further down the page, so this bar shows what the last answer did to it. */
export function ProgressStrip({ review, changes, isBriefPage, onTurnTo }: { review: Review; changes: BriefChanges; isBriefPage: boolean; onTurnTo: (step: 'questions' | 'brief') => void }) {
  const other = isBriefPage ? 'questions' : 'brief';
  const { count } = possibleProjects(review, changes);
  const { critical, important } = verdict(review, changes);
  const lastAnswer = Object.values(changes.answers).at(-1);
  const waitingFor = critical > 0 ? `${critical} critical still open` : important > 0 ? `${important} important still open` : 'Ready to price';
  return (
    <div className="relative flex items-center gap-4 border-t border-line bg-white px-4 py-2.5 text-ink">
      <span key={count} className="font-display just-counted min-w-14 text-3xl tabular-nums">{count}</span>
      <p className="min-w-0 flex-1 text-[0.9375rem] leading-snug" role="status">
        <span className="font-semibold">{count === 1 ? 'project left' : 'possible projects still fit'}</span>
        <span key={lastAnswer} className={`block truncate text-soft ${lastAnswer ? 'just-shown' : ''}`}>{lastAnswer ? `Added: ${lastAnswer}` : waitingFor}</span>
      </p>
      <a href={`#${other}`} onClick={(event) => { event.preventDefault(); onTurnTo(other); }} className="shrink-0 font-semibold underline underline-offset-4">{isBriefPage ? 'Questions' : 'See brief'}</a>
    </div>
  );
}
