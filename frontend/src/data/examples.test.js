/**
 * Keeps the example cards honest (T16): each summary is written by hand from its synthetic
 * application, so these checks fail if sampleApplications.json changes under it. They also check
 * the cards never state a result, because the model decides that when the example is scored.
 */
import { describe, expect, it } from 'vitest';

import { EXAMPLES } from './examples.js';

/** @param {string} id Sample id. @returns {object} The application of that example card. */
const app = (id) => EXAMPLES.find((e) => e.id === id).application;

describe('example cards', () => {
  it('matches the established customer to its values', () => {
    const a = app('V07');
    expect(a.name_email_similarity).toBeGreaterThan(0.8); // "closely matches the email"
    expect(a.current_address_months_count).toBeGreaterThan(144); // "over 12 years"
    expect(a.has_other_cards).toBe(1);
    expect([a.phone_home_valid, a.phone_mobile_valid]).toEqual([1, 1]);
  });

  it('matches the mixed-signals case to its values', () => {
    const a = app('V06');
    expect(a.email_is_free).toBe(1);
    expect(a.name_email_similarity).toBeLessThan(0.25); // "barely matches the name"
    expect(a.current_address_months_count).toBe(10);
    expect(a.phone_home_valid).toBe(0);
    expect(a.device_os).toBe('windows');
  });

  it('matches the high-risk profile to its values', () => {
    const a = app('V02');
    expect(a.name_email_similarity).toBeLessThan(0.1); // "unrelated to the name"
    expect(a.proposed_credit_limit).toBe(2000);
    expect(a.device_distinct_emails_8w).toBe(2);
    expect(a.keep_alive_session).toBe(0);
  });

  it('describes inputs only, never an outcome', () => {
    EXAMPLES.forEach((e) => {
      expect(Object.keys(e.application)).toHaveLength(26);
      expect(`${e.title} ${e.tag} ${e.summary}`).not.toMatch(/needs review|below review threshold|approved|rejected|fraudulent/i);
    });
  });
});
