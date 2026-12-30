import type { Metadata } from 'next';
import Link from 'next/link';
import { FoolTheCheck } from '@/components/FoolTheCheck';
import { Words } from '@/components/Words';
import { DAYS_KEPT } from '@/lib/server/briefStore';

export const metadata: Metadata = { title: 'How it works' };

const STEPS = [
  { title: 'The AI reads', text: 'Google’s Gemini lists what the client said, and must copy the exact words that prove each point.' },
  { title: 'Code checks', text: 'Our own code looks for every quote in the message. If the words are not there, the point is blocked. You can see what was blocked.' },
  { title: 'Code decides the label', text: 'A point is Confirmed only if its quote is real, fits the point it is used for, has no vague word like “modern” or “ASAP”, and names a real number or date where one is needed.' },
  { title: 'A checklist finds the gaps', text: 'Each type of project has decisions nobody can skip, such as the launch date and who sends the photos. Anything the client never mentioned becomes Missing.' },
  { title: 'You ask and the brief updates', text: 'Open points stay “To be confirmed” until the client answers or you write the answer in yourself.' },
];

export default function HowItWorksPage() {
  return (
    <>
    <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-6 sm:pt-16">
      <h1 className="headline"><Words accent="Code decides.">AI reads.</Words></h1>
      <p className="mt-5 text-xl">A guess that looks like a fact is what ruins projects. So the AI never gets the last word here.</p>
      <ol className="mt-10 space-y-6">
        {STEPS.map((step, position) => (
          <li key={step.title} className="grid grid-cols-[2.5rem_1fr] gap-x-3">
            <span className="font-display text-2xl text-amber" aria-hidden="true">{position + 1}</span>
            <div><h2 className="text-lg">{step.title}</h2><p className="mt-1.5">{step.text}</p></div>
          </li>
        ))}
      </ol>
      <p className="sheet mt-8 p-5"><strong>If the AI is busy or offline,</strong> BriefReady still works. Built-in rules read the message instead, and the page tells you so. The same checks apply.</p>

    </div>
    <FoolTheCheck />
    <div className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
      <h2 className="text-2xl">What it can get wrong</h2>
      <ul className="mt-4 list-disc space-y-2 pl-6">
        <li>A quote can be real and still be misread. That is why the client’s words always sit next to each point, and you can correct any label.</li>
        <li>The built-in rules know common English and some Hinglish. They miss unusual wording that the AI would catch.</li>
        <li>It reads one pasted message at a time, and text only. It can’t read screenshots, voice notes or files.</li>
        <li>It does not suggest a price. A price would be a guess.</li>
      </ul>

      <h2 id="privacy" className="mt-14 text-2xl">Privacy and AI use</h2>
      <ul className="mt-4 list-disc space-y-2 pl-6">
        <li>The text you paste is sent to Google’s Gemini. Google says free-tier text may be used to improve its products, so leave out names, phone numbers and private details.</li>
        <li>There are no accounts, ads or trackers. Your last review stays in your own browser.</li>
        <li>A brief is stored on our side only if you choose to save it. The link is long and random, and it works for anyone who has it. You can delete the brief at any time, and it is deleted after {DAYS_KEPT} days without changes.</li>
        <li>To limit how many reviews one visitor can run, we keep a scrambled ID, never your IP address. IDs older than 10 minutes are deleted at the next review.</li>
        <li>Text inside a message is treated as data. If it tries to give the AI orders, it is crossed out and ignored.</li>
        <li>Our server logs say whether the AI answered. They never include what you pasted.</li>
        <li>We used AI tools, mainly Claude, and also Google Gemini and Freebuff, to help plan, write and test this project.</li>
      </ul>
      <Link href="/" className="button-main mt-12">Review a message</Link>
    </div>
    </>
  );
}
