import type { Metadata } from 'next';
import { ClientQuestions } from '@/components/ClientQuestions';
import { readLink } from '@/lib/server/clientLinkStore';
import { isDatabaseConfigured, isId } from '@/lib/server/db';

export const dynamic = 'force-dynamic';
const title = 'A few questions about your project';
const description = 'Tap the answers. It takes about two minutes, with no app and no account.';
export const metadata: Metadata = { title: { absolute: title }, description, openGraph: { title, description }, robots: { index: false, follow: false } };

/** The page a client opens from the freelancer's link, usually on a phone. */
export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let problem = 'Ask the person who sent it to you for a new one.';
  if (isDatabaseConfigured() && isId(id)) {
    try {
      const link = await readLink(id);
      if (link) return <ClientQuestions id={id} request={link.request} questions={link.questions} saved={link.answers} />;
    } catch (error) {
      console.error('[links] page failed:', error instanceof Error ? error.message : 'unknown error');
      problem = 'The questions could not be loaded. Refresh this page in a minute.';
    }
  }
  return (
    <div className="client-page">
      <div className="client-column justify-center">
        <h1 className="text-3xl">This link doesn’t work any more</h1>
        <p className="mt-4 text-lg">{problem}</p>
      </div>
    </div>
  );
}
