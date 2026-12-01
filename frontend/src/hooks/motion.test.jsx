/**
 * Tests for the T17 motion helpers (NFR005): useCountUp lands exactly on the API value, starts a
 * later count from the value on screen, can show a setting as is on arrival, and returns the
 * value at once under reduced motion; the
 * Reveal block hides only when it starts below the first screen and motion is allowed, and shows
 * when it scrolls into view.
 */
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Reveal from '../components/Reveal.jsx';
import useCountUp from './useCountUp.js';

/** Pending animation-frame callbacks by id, driven by hand so each frame time is exact. */
let frames;
let nextId;

/**
 * Run every pending frame at the given time, as the browser would on one repaint.
 *
 * @param {number} now Frame timestamp in ms.
 */
function runFrame(now) {
  act(() => {
    const due = [...frames.values()];
    frames.clear();
    due.forEach((cb) => cb(now));
  });
}

/**
 * Stand-in for matchMedia that answers the reduced-motion query.
 *
 * @param {boolean} reduce Whether the visitor asks for reduced motion.
 */
function setReducedMotion(reduce) {
  window.matchMedia = (query) => ({
    matches: query.includes('prefers-reduced-motion') ? reduce : false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  });
}

/** Shows the hook's value for a target. */
function Probe({ target, fromZero = true }) {
  const value = useCountUp(target, { duration: 800, fromZero });
  return <p data-testid="value">{String(value)}</p>;
}

beforeEach(() => {
  frames = new Map();
  nextId = 0;
  vi.stubGlobal('requestAnimationFrame', (cb) => {
    nextId += 1;
    frames.set(nextId, cb);
    return nextId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id) => frames.delete(id));
  vi.spyOn(performance, 'now').mockReturnValue(1000);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete window.matchMedia;
});

describe('useCountUp', () => {
  it('returns the value at once when matchMedia is missing (tests, old browsers)', () => {
    render(<Probe target={0.731} />);
    expect(screen.getByTestId('value')).toHaveTextContent('0.731');
    expect(frames.size).toBe(0);
  });

  it('returns the value at once under reduced motion', () => {
    setReducedMotion(true);
    render(<Probe target={0.731} />);
    expect(screen.getByTestId('value')).toHaveTextContent('0.731');
  });

  it('counts up from 0 and lands exactly on the value', () => {
    setReducedMotion(false);
    render(<Probe target={0.731} />);
    expect(screen.getByTestId('value')).toHaveTextContent(/^0$/);
    runFrame(1400); // halfway through 800 ms
    const mid = Number(screen.getByTestId('value').textContent);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(0.731);
    runFrame(1800);
    expect(screen.getByTestId('value')).toHaveTextContent(/^0\.731$/);
    expect(frames.size).toBe(0);
  });

  it('shows a setting as is on arrival and counts only a later change (fromZero false)', () => {
    setReducedMotion(false);
    const { rerender } = render(<Probe target={0.301} fromZero={false} />);
    expect(screen.getByTestId('value')).toHaveTextContent(/^0\.301$/);
    runFrame(1400);
    expect(screen.getByTestId('value')).toHaveTextContent(/^0\.301$/);
    runFrame(1800);
    rerender(<Probe target={0.568} fromZero={false} />);
    runFrame(1001);
    const early = Number(screen.getByTestId('value').textContent);
    expect(early).toBeGreaterThan(0.301);
    expect(early).toBeLessThan(0.568);
    runFrame(1800);
    expect(screen.getByTestId('value')).toHaveTextContent(/^0\.568$/);
  });

  it('counts a new value from the one on screen, not from 0', () => {
    setReducedMotion(false);
    const { rerender } = render(<Probe target={0.9} />);
    runFrame(1800);
    rerender(<Probe target={0.5} />);
    runFrame(1001);
    const early = Number(screen.getByTestId('value').textContent);
    expect(early).toBeGreaterThan(0.5);
    expect(early).toBeLessThanOrEqual(0.9);
    runFrame(1800);
    expect(screen.getByTestId('value')).toHaveTextContent(/^0\.5$/);
  });
});

describe('Reveal', () => {
  /** Observers created by Reveal, with their callbacks, so a test can scroll one into view. */
  let observers;

  beforeEach(() => {
    observers = [];
    vi.stubGlobal('IntersectionObserver', class {
      constructor(cb) { this.cb = cb; this.disconnect = vi.fn(); observers.push(this); }
      observe() {}
    });
  });

  it('shows a block below the first screen once it scrolls into view', () => {
    setReducedMotion(false);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 5000 });
    render(<Reveal data-testid="block">Text</Reveal>);
    const block = screen.getByTestId('block');
    expect(block).toHaveAttribute('data-reveal', 'waiting');
    act(() => observers[0].cb([{ isIntersecting: true }]));
    expect(block).toHaveAttribute('data-reveal', 'shown');
    expect(observers[0].disconnect).toHaveBeenCalled();
  });

  it('never hides a block already on screen', () => {
    setReducedMotion(false);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 10 });
    render(<Reveal data-testid="block">Text</Reveal>);
    expect(screen.getByTestId('block')).not.toHaveAttribute('data-reveal');
  });

  it('never hides anything under reduced motion', () => {
    setReducedMotion(true);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 5000 });
    render(<Reveal as="section" data-testid="block" index={2}>Text</Reveal>);
    const block = screen.getByTestId('block');
    expect(block.tagName).toBe('SECTION');
    expect(block).not.toHaveAttribute('data-reveal');
    expect(block.style.getPropertyValue('--i')).toBe('2');
  });
});
