import { possibleProjects, verdict } from '@/lib/brief/buildBrief';
import type { BriefChanges } from '@/lib/brief/changes';
import type { Review } from '@/lib/review/types';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function VerdictBanner({ review, changes }: { review: Review; changes: BriefChanges }) {
  const state = verdict(review, changes);
  const projects = possibleProjects(review, changes);
  const texts = {
    wait: { title: 'Don’t give a price yet', detail: `${plural(state.critical, 'critical answer is', 'critical answers are')} still missing.`, look: 'border-rose-deep bg-rose-wash' },
    almost: { title: 'Nearly ready to price', detail: `Nothing critical is open. ${plural(state.important, 'important answer', 'important answers')} would make it safer.`, look: 'border-amber-deep bg-amber-wash' },
    ready: { title: 'Ready to price', detail: 'Every critical and important question has an answer.', look: 'border-leaf-deep bg-leaf-wash' },
  }[state.verdict];

  return (
    <section aria-labelledby="verdict" className={`grid gap-x-8 gap-y-4 rounded-2xl border-l-8 p-5 sm:grid-cols-[1fr_auto] sm:p-6 ${texts.look}`}>
      <div role="status">
        <h1 id="verdict" tabIndex={-1} className="text-2xl outline-none sm:text-3xl">{texts.title}</h1>
        <p className="mt-2 text-lg">{texts.detail}</p>
      </div>
      <div className="sm:max-w-72 sm:text-right">
        <p><span className="font-display text-4xl tabular-nums">{projects.count}</span></p>
        <p className="mt-1 text-[0.9375rem]">
          {projects.count === 1
            ? 'project fits everything you know now.'
            : `different projects still fit this message. ${projects.questions === 1 ? 'One big question is' : `The ${projects.questions} biggest questions are`} open, with 3 likely answers each.`}
        </p>
      </div>
    </section>
  );
}
