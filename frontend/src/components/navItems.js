/**
 * Navigation data shared by the sidebar, the bottom nav and the tests. One list keeps the
 * routes, labels and icons identical in every layout (S01-S05, FR006/FR010).
 */
import { ChartColumn, ClipboardList, Database, Gauge, LayoutList } from 'lucide-react';

/** The four workflow screens, in the order of the main flow. `step` is shown in the sidebar. */
export const WORKFLOW_ITEMS = [
  { to: '/', label: 'Overview', title: 'Dataset overview', Icon: Database, end: true, step: '01' },
  { to: '/assess', label: 'Assess', title: 'Assess an application', Icon: ClipboardList, step: '02' },
  { to: '/result', label: 'Result', title: 'Screening result', Icon: Gauge, step: '03' },
  { to: '/insights', label: 'Insights', title: 'Data insights', Icon: ChartColumn, step: '04' },
];

/** Reference screen (S05), shown in the sidebar and as a footer link on small screens. */
export const REFERENCE_ITEM = {
  to: '/states',
  label: 'States and errors',
  title: 'States and errors',
  Icon: LayoutList,
};
