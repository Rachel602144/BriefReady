'use client';

import { useEffect, useState } from 'react';

/** A time in the visitor's own time zone. The server can't know it, so it appears once the page runs in the browser. */
export function LocalTime({ at }: { at: string }) {
  const [text, setText] = useState('');
  useEffect(() => {
    const date = new Date(at);
    const isToday = date.toDateString() === new Date().toDateString();
    setText(date.toLocaleString('en-IN', { ...(isToday ? {} : { day: 'numeric', month: 'short' }), hour: 'numeric', minute: '2-digit' }));
  }, [at]);
  return <time dateTime={at}>{text && `at ${text}`}</time>;
}
