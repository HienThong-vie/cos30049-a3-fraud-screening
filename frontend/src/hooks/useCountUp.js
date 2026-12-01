/**
 * Count a figure towards its value (T17), so a new number reads as new: headline figures count up
 * from zero, and a re-scored model score counts from the old value to the new one. The figure
 * always lands exactly on the value from the API. With reduced motion, or where matchMedia is
 * missing (tests), the value is returned unchanged and nothing is animated.
 */
import { useEffect, useRef, useState } from 'react';

import useMotionAllowed, { easeOutExpo } from './useMotion.js';

/**
 * @param {number|null|undefined} target The value to show; null or a non-number is returned as is.
 * @param {object} [options]
 * @param {number} [options.duration] Length of each count in ms.
 * @param {number} [options.delay] Wait before the first count only, to line up with a CSS entrance.
 * @param {boolean} [options.active] False holds the figure at its start until it is in view.
 * @param {boolean} [options.fromZero] False shows the first value as is and counts only later
 *   changes, for a setting such as a threshold that should not look as if it moved on arrival.
 * @returns {number|null|undefined} The value to draw on this frame.
 */
export default function useCountUp(target, { duration = 800, delay = 0, active = true, fromZero = true } = {}) {
  const animate = useMotionAllowed() && Number.isFinite(target);
  // The frame value and the target it has fully reached; a figure counted from zero starts at 0.
  const [frame, setFrame] = useState(() => (fromZero ? { value: 0, reached: null } : { value: target, reached: target }));
  // Value drawn on the latest frame: the next count starts from here, not from zero.
  const drawn = useRef(fromZero ? 0 : target);
  // Set once the first count has moved, so later counts (a budget switch) start at once.
  const moved = useRef(false);

  useEffect(() => {
    if (!animate || !active) return undefined;
    const from = drawn.current;
    const begin = performance.now() + (moved.current ? 0 : delay);
    let id = requestAnimationFrame(function step(now) {
      const progress = Math.max(0, Math.min(1, (now - begin) / duration));
      if (progress > 0) moved.current = true;
      const value = progress >= 1 ? target : from + (target - from) * easeOutExpo(progress);
      drawn.current = value;
      setFrame({ value, reached: progress >= 1 ? target : null });
      if (progress < 1) id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [animate, active, target, duration, delay]);

  if (!animate) return target;
  return frame.reached === target ? target : frame.value;
}
