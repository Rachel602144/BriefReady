'use client';

import Link from 'next/link';
import { type CSSProperties, type PointerEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CLAIMS, LIES, MESSAGE, review, SLIPS, type Slip, timeTheCheck } from '@/lib/review/example';
import { sky } from '@/lib/sky/engine';
import { sea } from '@/lib/sky/sea';
import { BRIEF, GAPS, headingPlace, LABELS, PROOF, slipPlace, slipSize, type Table, threadPath } from './diveLayout';
import { setMood, setWater } from './SkyBackground';
import { StarText } from './StarText';
import { Words } from './Words';

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const inWords = (count: number) => NUMBER_WORDS[count] ?? String(count);
const BROUGHT_BACK = SLIPS.filter((slip) => slip.foundBy === 'rules').length;

/** `more` is left out on phones, where the slips need the space. */
const STEPS: { title: string; accent: string; text: string; more?: string }[] = [
  { title: 'The AI', accent: 'reads.', text: `Google’s Gemini lists what the client said, with the exact words as proof. Here we wrote its answer ourselves and hid ${inWords(LIES.length)} lies in it. Tap the ones you don’t believe.` },
  { title: 'No quote?', accent: 'It sinks.', text: 'Our own code, with no AI in it, looks for every quote in the message. A real quote is the line that holds a point up.', more: 'You can always see what was blocked, and why.' },
  { title: 'Code decides', accent: 'the label.', text: 'Confirmed needs a real quote that fits the point, no vague word like “modern”, and a real number or date where one is needed.', more: `Our built-in rules read the message too, and brought back ${inWords(BROUGHT_BACK)} things the AI got wrong.` },
  { title: 'A checklist', accent: 'finds the gaps.', text: 'Every type of project has decisions nobody can skip, such as who sends the photos. Whatever the client never mentioned becomes Missing.' },
  { title: 'You ask.', accent: 'The brief fills in.', text: `The ${inWords(review.questions.length)} open points become questions with ready answers. Until the client answers, the brief says “To be confirmed”.`, more: 'After that, both sides mean the same project.' },
];
const HEADINGS = [{ status: 'confirmed', name: 'Confirmed' }, { status: 'unclear', name: 'Unclear' }, { status: 'missing', name: 'Missing' }] as const;
/** The words in the message that prove something, in reading order. Nothing overlaps. */
const PROOFS = SLIPS.flatMap((slip) => (slip.quote ? [{ slip, start: slip.quote.start, end: slip.quote.start + slip.quote.text.length }] : [])).sort((first, second) => first.start - second.start);

const SCREENS_PER_STEP = 85;
/** The slips come out once this much of the screen is under water. */
const OPENS_AT = 0.6;
const LEAVES_AT = 0.6;
const between = (low: number, value: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * Follows one message under the surface, step by step, as you scroll.
 * The camera goes under water with the page, and comes up again for the last step.
 */
export function MessageDive() {
  const story = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const tableBox = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLParagraphElement>(null);
  const [step, setStep] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [table, setTable] = useState<Table>({ width: 900, height: 600, messageBottom: 100 });
  const [knots, setKnots] = useState<Record<string, { x: number; y: number }>>({});
  const [doubted, setDoubted] = useState<ReadonlySet<string>>(new Set());
  const [checkTime, setCheckTime] = useState<number | null>(null);

  // Where the page is decides the step, and how much of the screen is under water.
  useEffect(() => {
    let last = -1;
    const follow = () => {
      if (!story.current || !stage.current) return;
      const box = story.current.getBoundingClientRect();
      const share = between(0, 1 - box.top / innerHeight, 1);
      const way = between(0, -box.top / (box.height - stage.current.offsetHeight), 1) * STEPS.length;
      const now = Math.min(Math.floor(way), STEPS.length - 1);
      const isGone = box.bottom < innerHeight * LEAVES_AT;
      sea.lookUpFrom(scrollY + box.bottom - innerHeight);
      sea.dive(now === BRIEF ? 0 : share, between(0, way / BRIEF, 1));
      setWater(now === BRIEF ? 0 : share, now === BRIEF);
      sea.show(isGone ? null : now === BRIEF ? 1 : CLAIMS.length);
      setStep(now);
      setIsOpen(share > OPENS_AT);
      const scene = isGone ? -2 : now;
      if (scene === last) return;
      if (now === BRIEF && !isGone) sky.rush(1);
      setMood(now === BRIEF && !isGone ? 'safe' : 'calm');
      last = scene;
    };
    follow();
    addEventListener('scroll', follow, { passive: true });
    addEventListener('resize', follow);
    return () => {
      removeEventListener('scroll', follow);
      removeEventListener('resize', follow);
      sea.dive(0, 0);
      setWater(0);
      sea.lookUpFrom(0);
      sea.show(null);
      setMood('calm');
    };
  }, []);

  // The slips and the lines need to know how big everything is. That changes with the window and with the fonts.
  useLayoutEffect(() => {
    const measure = () => {
      if (!tableBox.current || !bubble.current) return;
      const { offsetWidth: width, offsetHeight: height } = tableBox.current;
      setTable({ width, height, messageBottom: bubble.current.offsetTop + bubble.current.offsetHeight });
      // Words can wrap. The line then starts at their last part.
      const frame = bubble.current.getBoundingClientRect();
      const toPixels = bubble.current.offsetWidth / frame.width;
      const { offsetLeft, offsetTop } = bubble.current;
      setKnots(Object.fromEntries([...bubble.current.querySelectorAll<HTMLElement>('[data-proof]')].map((words) => {
        const part = [...words.getClientRects()].at(-1)!;
        return [words.dataset.proof!, { x: offsetLeft + (part.left + part.width / 2 - frame.left) * toPixels, y: offsetTop + (part.bottom - frame.top) * toPixels }];
      })));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(tableBox.current!);
    observer.observe(bubble.current!);
    void document.fonts.ready.then(measure);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (step !== PROOF) return undefined;
    setCheckTime((current) => current ?? timeTheCheck());
    const timer = setTimeout(() => {
      for (const slip of stage.current?.querySelectorAll('[data-state="blocked"]') ?? []) sky.burst(slip.getBoundingClientRect(), 'rose', 0.07);
    }, 420);
    return () => clearTimeout(timer);
  }, [step]);

  const goTo = (index: number) => {
    const box = story.current!.getBoundingClientRect();
    const room = box.height - stage.current!.offsetHeight;
    scrollTo({ top: scrollY + box.top + (room * (index + 0.5)) / STEPS.length });
  };
  const doubt = (slip: Slip) => {
    if (step > 0) return;
    setDoubted((current) => { const next = new Set(current); if (!next.delete(slip.id)) next.add(slip.id); return next; });
  };
  const lean = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !tableBox.current) return;
    tableBox.current.style.setProperty('--lean-x', ((event.clientX / innerWidth) * 2 - 1).toFixed(3));
    tableBox.current.style.setProperty('--lean-y', ((event.clientY / innerHeight) * 2 - 1).toFixed(3));
  };

  const size = slipSize(table, step);
  const isMarked = (slip: Slip) => step >= (slip.foundBy === 'ai' ? PROOF : LABELS);
  const message: ReactNode[] = [];
  PROOFS.forEach(({ slip, start, end }, position) => {
    message.push(MESSAGE.slice(PROOFS[position - 1]?.end ?? 0, start));
    message.push(<span key={slip.id} data-proof={slip.id} className={isMarked(slip) ? `mark mark-drawn mark-${slip.status}` : 'mark'} style={{ animationDelay: `${position * 110}ms` }}>{MESSAGE.slice(start, end)}</span>);
  });
  message.push(MESSAGE.slice(PROOFS.at(-1)?.end ?? 0));

  return (
    <section ref={story} id="story" aria-labelledby="story-title" className="relative -scroll-mt-6" style={{ height: `${STEPS.length * SCREENS_PER_STEP + 100}svh` }}>
      <div className="sr-only">
        <h2 id="story-title">One message, step by step</h2>
        <ol>{STEPS.map((one) => <li key={one.title}><h3>{one.title} {one.accent}</h3><p>{one.text} {one.more}</p></li>)}</ol>
      </div>

      <div ref={stage} onPointerMove={lean} className="sticky top-0 h-svh overflow-clip">
        <div className="wide grid h-full grid-rows-[auto_minmax(0,1fr)] gap-x-12 gap-y-3 py-4 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)] lg:grid-rows-1 lg:py-8 xl:grid-cols-[minmax(0,27rem)_minmax(0,1fr)] xl:gap-x-14">
          <div className="relative z-10 min-h-60 sm:min-h-56 lg:self-center">
            <ol aria-label="Steps" className="flex gap-2">
              {STEPS.map((one, index) => (
                <li key={one.title}>
                  <button type="button" onClick={() => goTo(index)} aria-current={index === step ? 'step' : undefined} aria-label={`Step ${index + 1}: ${one.title} ${one.accent}`} className={`font-display grid size-9 place-items-center rounded-full border text-sm transition-colors lg:size-11 lg:text-base ${index === step ? 'border-amber bg-amber text-navy' : index < step ? 'border-white bg-white/15' : 'border-white/45 hover:border-white'}`}>{index + 1}</button>
                </li>
              ))}
            </ol>
            <div key={step} data-testid="step">
              <p aria-hidden="true" className="font-display mt-3 text-[1.65rem] leading-tight sm:text-4xl lg:mt-6 lg:text-[clamp(2rem,3.3vw,3.4rem)] lg:leading-[1.1]"><Words accent={STEPS[step]!.accent} tone={step === BRIEF ? 'leaf' : 'amber'}>{STEPS[step]!.title}</Words></p>
              <p aria-hidden="true" className="land mt-2 leading-snug [text-shadow:0_1px_10px_rgb(0_10_25/0.8)] sm:text-lg lg:mt-5 lg:text-xl lg:leading-normal">{STEPS[step]!.text}<span className="max-sm:hidden"> {STEPS[step]!.more}</span></p>
              {step === PROOF && <Score doubted={doubted} time={checkTime} />}
              {step === BRIEF && <p className="land mt-4 lg:mt-7"><Link href="/#paste" className="button-main px-6">Try it on your own message</Link></p>}
            </div>
          </div>

          <div ref={tableBox} className="dive-table relative" style={{ '--slip-w': `${size.width}px`, '--slip-h': `${size.height}px` } as CSSProperties}>
            <div className="dive-lean absolute inset-0">
              <svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible" fill="none">
                {PROOFS.filter(({ slip }) => slip.foundBy === 'ai').map(({ slip }, position) => knots[slip.id] && (
                  <path key={slip.id} d={threadPath(knots[slip.id]!, slipPlace(slip, PROOF, table, true), slipSize(table, PROOF).height)} pathLength={1} className={`thread thread-${slip.status}`} data-on={step === PROOF} style={{ '--i': position } as CSSProperties} />
                ))}
              </svg>
              <p ref={bubble} className={`dive-message relative mx-auto max-w-4xl lg:mt-[clamp(0px,(100svh-44rem)*0.3,8rem)] overflow-hidden rounded-2xl rounded-bl-sm bg-[#e4e6eb] px-4 py-2 text-[0.9375rem] leading-normal text-[#1c1e21] sm:py-2.5 sm:text-xl sm:leading-relaxed lg:px-6 lg:py-4 lg:text-[clamp(1.125rem,1.55vw,1.5rem)] ${step === BRIEF ? 'dive-message-gone' : ''}`}>
                {message}
                {isOpen && step === 0 && <span aria-hidden="true" className="scan-once" />}
              </p>

              {HEADINGS.map(({ status, name }) => {
                const place = headingPlace(status, table);
                const isOn = step >= (status === 'missing' ? GAPS : LABELS) && step < BRIEF;
                return <p key={status} aria-hidden={!isOn} className={`font-display absolute top-0 left-0 transition-opacity duration-500 lg:text-xl ${isOn ? 'delay-300' : 'opacity-0'}`} style={{ transform: `translate(${place.x}px, ${place.y}px)` }}>{name} <span className="text-mist">{SLIPS.filter((slip) => slip.status === status).length}</span></p>;
              })}

              {SLIPS.map((slip, index) => {
                const place = slipPlace(slip, step, table, isOpen);
                const isBlocked = slip.status === 'blocked' && step >= PROOF;
                const isGuess = step === 0 && slip.foundBy === 'ai';
                return (
                  <button
                    key={slip.id} type="button" onClick={() => doubt(slip)} data-state={isBlocked ? 'blocked' : slip.status === 'missing' ? 'missing' : 'paper'}
                    aria-pressed={isGuess ? doubted.has(slip.id) : undefined} disabled={!isGuess} className="slip"
                    style={{
                      '--i': index, visibility: place.isShown ? 'visible' : 'hidden', opacity: place.isShown ? 1 : 0,
                      transform: `translate(calc(${place.x.toFixed(1)}px - 50%), calc(${place.y.toFixed(1)}px - 50%)) perspective(56rem) translateZ(${place.z}px) rotateX(${place.tilt}deg) rotateY(${place.turn}deg) rotateZ(${place.roll}deg) scale(${place.size})`,
                    } as CSSProperties}
                  >
                    <span className={`slip-paper ${doubted.has(slip.id) && step === 0 ? 'slip-doubted' : ''}`}>
                      <span className={`shrink-0 font-bold ${size.height < 34 ? 'text-xs leading-[1.1]' : size.height < 50 ? 'text-[0.8125rem] leading-[1.15]' : 'text-[0.9375rem] sm:text-[1.0625rem] xl:text-[1.1875rem]'}`}>{slip.label}</span>
                      <SlipDetail slip={slip} step={step} isTight={size.height < 50} />
                      {isBlocked && <span className="slip-stamp stamped">Blocked</span>}
                      {isGuess && doubted.has(slip.id) && <span className="slip-stamp stamped">A lie?</span>}
                    </span>
                  </button>
                );
              })}

              {step === BRIEF && (
                <div className="land absolute inset-x-0 top-0 max-lg:text-center lg:left-[34%]">
                  <StarText tone="leaf" className="text-[8rem] sm:text-[11rem] lg:text-[min(16rem,34dvh)]">1</StarText>
                  <p className="on-sea mt-1 text-lg [text-shadow:0_1px_12px_#000] max-lg:mx-auto sm:text-2xl">project left. Now a price means something.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function SlipDetail({ slip, step, isTight }: { slip: Slip; step: number; isTight: boolean }) {
  if (isTight) return null;
  if (slip.status === 'missing') return <span className="mt-0.5 block text-[0.9375rem] leading-snug text-mist">Never mentioned</span>;
  if (slip.status === 'blocked' && step >= PROOF) return <span className="mt-0.5 block text-[0.8125rem] leading-snug sm:text-[0.9375rem] xl:text-base xl:leading-snug">{slip.reason}</span>;
  const words = `“${slip.claimedQuote ?? slip.quote?.text}”`;
  return <span className="mt-0.5 block text-[0.8125rem] leading-snug sm:text-[0.9375rem] xl:text-base xl:leading-snug">{step >= LABELS ? <span className={`mark mark-${slip.status}`}>{words}</span> : words}</span>;
}

/** How the visitor did against the code. The time is measured on their own device. */
function Score({ doubted, time }: { doubted: ReadonlySet<string>; time: number | null }) {
  const caught = LIES.filter((lie) => doubted.has(lie.id)).length;
  const wronged = doubted.size - caught;
  const speed = time === null ? '' : time < 0.1 ? ' in under 0.1 milliseconds' : ` in ${time.toFixed(1)} milliseconds`;
  return (
    <p role="status" className="land mt-3 font-semibold sm:text-lg lg:mt-5 lg:text-xl">
      {doubted.size > 0 && <>You caught {caught} of {LIES.length}{wronged > 0 && ` and doubted ${wronged} that ${wronged === 1 ? 'is' : 'are'} true`}. </>}
      <span className="text-sky">The code caught {doubted.size > 0 ? `all ${LIES.length}` : `all ${inWords(LIES.length)}`}{speed}.</span>
    </p>
  );
}
