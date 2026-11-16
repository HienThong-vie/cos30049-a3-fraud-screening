/**
 * Vitest setup: adds the Testing Library DOM matchers (toBeInTheDocument and friends)
 * and unmounts rendered components after each test.
 */
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});
