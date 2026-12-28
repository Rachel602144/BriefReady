import type { Metadata } from 'next';
import Link from 'next/link';
import { Workspace } from '@/components/Workspace';
import { isBriefId, isDatabaseConfigured, readBrief } from '@/lib/server/briefStore';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Saved brief', robots: { index: false, follow: false } };

export default async function SavedBriefPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let problem = 'There is no brief at this link. It may have been deleted.';
  if (isDatabaseConfigured() && isBriefId(id)) {
    try {
      const saved = await readBrief(id);
      if (saved) return <Workspace canSave saved={saved} />;
    } catch (error) {
      console.error('[briefs] page failed:', error instanceof Error ? error.message : 'unknown error');
      problem = 'The saved brief could not be reached. Refresh this page in a minute.';
    }
  }
  return (
    <div className="mx-auto max-w-2xl px-4 py-20 sm:px-6">
      <h1 className="text-3xl">This brief can’t be opened</h1>
      <p className="mt-4 text-lg">{problem}</p>
      <Link href="/" className="button-main mt-8">Review a new message</Link>
    </div>
  );
}
