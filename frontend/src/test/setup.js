/**
 * Vitest setup: adds the Testing Library DOM matchers (toBeInTheDocument and friends),
 * and unmounts rendered components after each test.
 */
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// jsdom lacks the layout APIs that Radix primitives (slider, toggle group, sheet) call. These
// stubs do nothing; the tests check behaviour, not geometry.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    /** No-op observe. */
    observe() {}
    /** No-op unobserve. */
    unobserve() {}
    /** No-op disconnect. */
    disconnect() {}
  };
}
if (!Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
}
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};

afterEach(() => {
  cleanup();
});
