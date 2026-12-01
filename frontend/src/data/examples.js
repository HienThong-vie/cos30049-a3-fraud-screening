/**
 * Plain-language cards for three of the synthetic reference cases in sampleApplications.json
 * (T16). Each card describes what is in the application, taken from its field values, and what
 * it was built to test; it never states the result, because the model decides that when scored.
 */
import samples from './sampleApplications.json';

/** Card text by sample id, in the order the cards are shown (lowest risk profile first). */
const CARDS = [
  {
    id: 'V07',
    title: 'Established customer',
    tag: 'Built to look low-risk',
    summary: 'Name closely matches the email, over 12 years at the current address, already holds other cards, both phone numbers valid.',
  },
  {
    id: 'V06',
    title: 'Short history, mixed signals',
    tag: 'Built to sit near the review line',
    summary: 'Free email that barely matches the name, 10 months at the current address, no valid home phone, applied from Windows.',
  },
  {
    id: 'V02',
    title: 'High-risk profile',
    tag: 'Built to look high-risk',
    summary: 'Email unrelated to the name, a high credit limit of 2,000, two emails used on the same device, session not kept alive.',
  },
];

/** The example cards with their synthetic application attached. */
export const EXAMPLES = CARDS.map((card) => ({
  ...card,
  application: samples.find((s) => s.id === card.id).application,
}));
