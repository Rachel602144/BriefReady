'use client';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-20 sm:px-6">
      <h1 className="text-3xl">This page stopped working</h1>
      <p className="mt-4 text-lg">Your last review is still kept in this browser. Load the page again to continue.</p>
      <button type="button" onClick={reset} className="button-main mt-8">Load the page again</button>
    </div>
  );
}
