/**
 * Navigation data shared by the sidebar, the bottom nav and the tests. One list keeps the
 * routes, labels and icons identical in every layout (S01-S05, FR006/FR010).
 */
import { ChartColumn, ClipboardList, Database, Gauge } from 'lucide-react';

/** The four workflow screens, in the order of the main flow. */
export const WORKFLOW_ITEMS = [
  { to: '/', label: 'Overview', title: 'Screen a bank account application', Icon: Database, end: true },
  { to: '/assess', label: 'Assess', title: 'Assess an application', Icon: ClipboardList },
  { to: '/result', label: 'Result', title: 'Screening result', Icon: Gauge },
  { to: '/insights', label: 'Insights', title: 'Data insights', Icon: ChartColumn },
];
