/**
 * Navigation data shared by the top bar, the bottom nav and the tests (T16). One list keeps the
 * routes, labels and icons identical in every layout. Four destinations in plain words: start
 * here, check an application, ask the assistant, read about the data and model.
 */
import { ChartColumn, ClipboardList, House, Sparkle } from './icons.js';

/**
 * Main destinations. `label` is shown on wide screens, `short` in the bottom nav on phones.
 * `also` lists other paths that belong to the same destination (a result belongs to "Check").
 */
export const NAV_ITEMS = [
  { to: '/', label: 'Home', short: 'Home', title: 'Home', Icon: House, end: true },
  { to: '/assess', label: 'Check an application', short: 'Check', title: 'Check an application', Icon: ClipboardList, also: ['/result'] },
  { to: '/assistant', label: 'Assistant', short: 'Assistant', title: 'Ask the assistant', Icon: Sparkle },
  { to: '/insights', label: 'Data & model', short: 'Data', title: 'Data and model', Icon: ChartColumn },
];

/** Reference screen (S05), linked from the footer. */
export const REFERENCE_ITEM = { to: '/states', label: 'States and errors', title: 'States and errors' };

/**
 * Whether a nav item is the current destination.
 *
 * @param {{to: string, end?: boolean, also?: string[]}} item Nav item.
 * @param {string} pathname Current path.
 * @returns {boolean} True when the item should show as current.
 */
export function isCurrent(item, pathname) {
  const match = (base) => (base === '/' ? pathname === '/' : pathname === base || pathname.startsWith(`${base}/`));
  if (item.end) return pathname === item.to;
  return match(item.to) || (item.also ?? []).some(match);
}
