/**
 * Footer with the synthetic-data notice, the decision-support wording, the data credit and a
 * link to the States screen on small screens (NFR004, OOS03).
 */
import { Link } from 'react-router-dom';

import { Separator } from './ui/separator.jsx';

/**
 * @returns {JSX.Element} The page footer.
 */
export default function Footer() {
  return (
    <footer className="mt-10 flex flex-col gap-2 pb-2">
      <Separator />
      <p className="text-xs text-muted-foreground">
        BAF data: Jesus et al. 2022, CC BY-NC-SA 4.0. Synthetic data only. Decision support, not a decision.
      </p>
      <p className="text-xs md:hidden">
        <Link to="/states" className="text-primary underline underline-offset-4">States and errors</Link>
      </p>
    </footer>
  );
}
