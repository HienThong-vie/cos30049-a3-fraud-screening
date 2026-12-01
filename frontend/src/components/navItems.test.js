/**
 * Tests for the shared navigation data (T16): four destinations, and the rule that decides which
 * one shows as current, including a result page counting as "Check an application".
 */
import { describe, expect, it } from 'vitest';

import { NAV_ITEMS, isCurrent } from './navItems.js';

/** @param {string} to Route of an item. @returns {object} The item. */
const item = (to) => NAV_ITEMS.find((i) => i.to === to);

describe('navigation items', () => {
  it('lists the four destinations in order', () => {
    expect(NAV_ITEMS.map((i) => i.to)).toEqual(['/', '/assess', '/assistant', '/insights']);
  });

  it('marks Home only on the home path', () => {
    expect(isCurrent(item('/'), '/')).toBe(true);
    expect(isCurrent(item('/'), '/assess')).toBe(false);
  });

  it('marks Check on the form and on any result page', () => {
    ['/assess', '/result', '/result/p_123'].forEach((path) => expect(isCurrent(item('/assess'), path)).toBe(true));
    expect(isCurrent(item('/assess'), '/results-archive')).toBe(false);
  });

  it('marks Data on the insights page only', () => {
    expect(isCurrent(item('/insights'), '/insights')).toBe(true);
    expect(isCurrent(item('/insights'), '/assistant')).toBe(false);
  });
});
