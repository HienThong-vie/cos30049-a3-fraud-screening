/**
 * S05 States and errors (FR010, NFR007). Placeholder; the real state components are added
 * as the screens that use them are built.
 */
import PageHeader from '../components/PageHeader.jsx';
import Placeholder from '../components/Placeholder.jsx';

/**
 * @returns {JSX.Element} The states page.
 */
export default function StatesPage() {
  return (
    <>
      <PageHeader
        title="States and errors"
        description="Loading, empty, invalid, service-down and timeout states, each with a recovery action."
      />
      <Placeholder title="State gallery" task="the states task" />
    </>
  );
}
