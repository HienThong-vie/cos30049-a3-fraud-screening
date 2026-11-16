/**
 * S02 Assess an application (FR001-FR003). Placeholder; the schema-driven form is task K07.
 */
import PageHeader from '../components/PageHeader.jsx';
import Placeholder from '../components/Placeholder.jsx';

/**
 * @returns {JSX.Element} The assess page.
 */
export default function AssessPage() {
  return (
    <>
      <PageHeader
        title="Assess an application"
        description="Enter one synthetic application. Fields come from the service schema."
      />
      <Placeholder title="Application form" task="the form task (K07)" />
    </>
  );
}
