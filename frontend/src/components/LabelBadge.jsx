/**
 * Review-label badge (FR004, NFR005): "Needs review" in ochre with a flag, "Below review
 * threshold" in slate with a minus sign. Always icon plus text, never colour alone, and never
 * green, because a score below the threshold does not mean an application is genuine.
 */
import { CircleMinus, Flag } from '@/components/icons.js';

import { cn } from '@/lib/utils';
import { Badge } from './ui/badge.jsx';

/**
 * @param {object} props
 * @param {string} props.label The label exactly as the API returned it.
 * @param {'sm'|'lg'} [props.size] "lg" for the result headline.
 * @param {string} [props.className] Layout classes.
 * @returns {JSX.Element} The badge.
 */
export default function LabelBadge({ label, size = 'sm', className }) {
  const review = label === 'Needs review';
  const Icon = review ? Flag : CircleMinus;
  return (
    <Badge
      variant={review ? 'review' : 'below'}
      className={cn(size === 'lg' && 'gap-1.5 px-2.5 py-1 text-body [&>svg]:size-4', className)}
    >
      <Icon aria-hidden />
      <span>{label}</span>
    </Badge>
  );
}
