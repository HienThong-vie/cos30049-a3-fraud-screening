/**
 * Navigation data shared by the top bar, the bottom nav and the tests (T16). One list keeps the
 * routes, labels and icons identical in every layout. Five destinations in plain words: start
 * here, check an application, ask the assistant, read about the data and model, and the team and
 * credits (T20).
 */
import { ChartColumn, ClipboardList, House, Sparkle, Users } from './icons.js';

/**
 * Main destinations. `label` is shown on wide screens, `short` in the bottom nav on phones.
 * `also` lists other paths that belong to the same destination (a result belongs to "Check").
 */
export const NAV_ITEMS = [
  { to: '/', label: 'Home', short: 'Home', title: 'Home', Icon: House, end: true },
  { to: '/assess', label: 'Check an application', short: 'Check', title: 'Check an application', Icon: ClipboardList, also: ['/result'] },
  { to: '/assistant', label: 'Assistant', short: 'Assistant', title: 'Ask the assistant', Icon: Sparkle },
  { to: '/insights', label: 'Data & model', short: 'Data', title: 'Data and model', Icon: ChartColumn },
  { to: '/about', label: 'About', short: 'About', title: 'About and credits', Icon: Users },
];

/** Reference screen (S05), linked from the footer. */
export const REFERENCE_ITEM = { to: '/states', label: 'States and errors', title: 'States and errors' };

/** Whether `item` ({to, end?, also?}) is the current destination for `pathname`. */
export function isCurrent(item, pathname) {
  const match = (base) => (base === '/' ? pathname === '/' : pathname === base || pathname.startsWith(`${base}/`));
  if (item.end) return pathname === item.to;
  return match(item.to) || (item.also ?? []).some(match);
}
