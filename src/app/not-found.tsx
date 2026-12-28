import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-20 sm:px-6">
      <h1 className="text-3xl">There is no page here</h1>
      <p className="mt-4 text-lg">Check the address, or start with a new message.</p>
      <Link href="/" className="button-main mt-8">Review a new message</Link>
    </div>
  );
}
