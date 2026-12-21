import { useState } from 'react';

/** `value`, except while `hold` is set: then the value from just before it was. */
export function useHeld<T>(value: T, hold: boolean): T {
  const [kept, setKept] = useState(value);
  if (!hold && !Object.is(kept, value)) setKept(value);
  return hold ? kept : value;
}
