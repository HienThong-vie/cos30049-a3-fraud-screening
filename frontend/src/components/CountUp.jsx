/**
 * A figure that counts towards its value (T17), for headline numbers taken from the API. It waits
 * until it is on screen, so figures further down the page count when the visitor reaches them.
 * The formatter runs on every frame, so separators and decimals stay in place while it counts,
 * and the last frame is the exact formatted value (see useCountUp).
 */
import { useEffect, useRef, useState } from 'react';

import useCountUp from '../hooks/useCountUp.js';
import useMotionAllowed from '../hooks/useMotion.js';

/**
 * The figure. `format(n)` turns a frame value into text; `duration` and `delay` are in ms;
 * `fromZero` false shows the first value as is and counts only changes.
 */
export default function CountUp({ value, format, duration, delay, fromZero, className }) {
  const ref = useRef(null);
  const motion = useMotionAllowed();
  const observable = motion && typeof IntersectionObserver === 'function';
  const [seen, setSeen] = useState(false);

  // Start counting the first time the figure is on screen; without an observer it starts at once.
  useEffect(() => {
    const el = ref.current;
    if (!observable || seen || !el) return undefined;
    // Same margin as Reveal, so a figure inside a revealed block starts with the block's rise.
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setSeen(true);
        observer.disconnect();
      }
    }, { rootMargin: '0px 0px -6% 0px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [observable, seen]);

  const shown = useCountUp(value, { duration, delay, fromZero, active: seen || !observable });
  return <span ref={ref} className={className}>{format(shown)}</span>;
}
