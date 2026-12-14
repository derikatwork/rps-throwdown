import { useEffect, useRef } from 'react';

/** Move focus to a screen's heading when it appears, so keyboard and screen-reader users land on it. */
export function useFocusHeading<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return ref;
}
