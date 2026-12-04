/**
 * S05 States and errors (FR010, NFR007): a reference gallery of every request state the app
 * uses (loading, empty, invalid, service down, model unavailable, timeout), each shown with the
 * same component the screens use and its recovery action. Nothing here calls the service.
 */
import { ClipboardList } from 'lucide-react';
import { Link } from 'react-router-dom';

import ErrorNotice from '../components/ErrorNotice.jsx';
import PageHeader from '../components/PageHeader.jsx';
import ErrorSummary from '../components/assess/ErrorSummary.jsx';
import { Button } from '../components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card.jsx';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../components/ui/empty.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';
import useToast from '../hooks/useToast.js';

/**
 * One labelled example in the gallery.
 *
 * @param {{code: string, title: string, when: string, children: import('react').ReactNode}} props Content.
 * @returns {JSX.Element} A card holding the example.
 */
function Example({ code, title, when, children }) {
  const id = `state-${code}`;
  return (
    <Card role="region" aria-labelledby={id}>
      <CardHeader>
        <CardTitle id={id} role="heading" aria-level={2} className="flex items-baseline gap-2">
          <span className="font-mono text-2xs font-normal text-muted-foreground">{code}</span>
          {title}
        </CardTitle>
        <CardDescription>{when}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/**
 * @returns {JSX.Element} The states page.
 */
export default function StatesPage() {
  const toast = useToast();
  /** Example recovery action: real screens repeat the request; here it only confirms the click. */
  const demoRetry = () => toast('On a live screen, Retry sends the request again.', 'info');
  return (
    <>
      <PageHeader
        title="Demo error states"
        description="Examples of the messages you might see while using the app."
      />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Example code="S05.1" title="Loading" when="Shown while the page loads.">
          <div role="status" aria-label="Loading example" className="flex flex-col gap-2">
            <Skeleton className="h-6 w-2/5" />
            <Skeleton className="h-24" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        </Example>
        <Example code="S05.2" title="Empty" when="Shown before you score an application.">
          <Empty className="border border-dashed p-6 md:p-6">
            <EmptyHeader>
              <EmptyMedia variant="icon"><ClipboardList aria-hidden /></EmptyMedia>
              <EmptyTitle>No result yet</EmptyTitle>
              <EmptyDescription>Assess an application to see its model score here.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button asChild size="sm"><Link to="/assess">Assess an application</Link></Button>
            </EmptyContent>
          </Empty>
        </Example>
        <Example code="S05.3" title="Invalid entries" when="Shown when a form field needs to be corrected.">
          <ErrorSummary
            title="Fix 2 fields before you submit"
            items={[
              { name: null, text: 'Applicant: Internal credit risk score. Must be from -170 to 389. You entered 999.' },
              { name: null, text: 'Session: Session length in minutes. Enter a number.' },
            ]}
            onJump={() => {}}
            role="note"
          />
        </Example>
        <Example code="S05.4" title="Service down" when="Shown when the app cannot reach the server.">
          <ErrorNotice error={{ kind: 'network' }} what="score this application" onRetry={demoRetry} note="Your entries are kept." role="note" />
        </Example>
        <Example code="S05.5" title="Model unavailable" when="Shown when the scoring model is unavailable.">
          <ErrorNotice error={{ kind: 'model_unavailable' }} what="score this application" onRetry={demoRetry} role="note" />
        </Example>
        <Example code="S05.6" title="Timeout" when="Shown when a request takes too long.">
          <ErrorNotice error={{ kind: 'timeout' }} what="load the chart" onRetry={demoRetry} role="note" />
        </Example>
      </div>
    </>
  );
}
