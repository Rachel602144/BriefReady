import { useEffect } from 'react';
import { sea } from './sea';

/** Shows this many sheets on the sea while the component is on the page. */
export function useSheets(count: number) {
  useEffect(() => { sea.show(count); }, [count]);
  useEffect(() => () => sea.show(null), []);
}
