/**
 * Scroll reveal (T17): a block below the first screen rises into place the first time it scrolls
 * into view, with an optional stagger index. The hidden state is set by script only, so content
 * already on screen, reduced motion (NFR005), print, tests and browsers without
 * IntersectionObserver simply show the block. Nothing is removed from the accessibility tree,
 * and focusing or finding text inside a waiting block scrolls it into view, which reveals it.
 */
import { useLayoutEffect, useRef } from 'react';

import { motionAllowed } from '../hooks/useMotion.js';

/** Share of the window height a block must start below to be revealed rather than shown. */
const FOLD = 0.92;

/**
 * @param {object} props
 * @param {keyof JSX.IntrinsicElements} [props.as] Element to render (div by default).
 * @param {number} [props.index] Stagger position: each step adds 90 ms of delay.
 * @param {object} [props.style] Inline styles, merged with the stagger variable.
 * @param {import('react').ReactNode} props.children Content.
 * @returns {JSX.Element} The element.
 */
export default function Reveal({ as: Tag = 'div', index = 0, style, children, ...rest }) {
  const ref = useRef(null);

  // Why a layout effect: the block must be marked hidden before the first paint, or it would
  // flash in place and then jump down to start its rise.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !motionAllowed() || typeof IntersectionObserver !== 'function') return undefined;
    // On screen already: the page entrance animates it, so it needs no second effect.
    if (el.getBoundingClientRect().top < window.innerHeight * FOLD) return undefined;
    el.dataset.reveal = 'waiting';
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        el.dataset.reveal = 'shown';
        observer.disconnect();
      }
    }, { rootMargin: '0px 0px -6% 0px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <Tag ref={ref} style={{ ...style, '--i': index }} {...rest}>
      {children}
    </Tag>
  );
}
