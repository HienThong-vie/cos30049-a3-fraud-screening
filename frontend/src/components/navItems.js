/**
 * Navigation data shared by the sidebar, the bottom nav and the tests. One list keeps the
 * routes, labels and icons identical in every layout (S01-S05, FR006/FR010).
 */
import { BarChartOutlined, GridViewOutlined, ListAltOutlined, SpeedOutlined, StorageOutlined } from '@mui/icons-material';

/** The four workflow screens, in the order of the main flow. */
export const WORKFLOW_ITEMS = [
  { to: '/', label: 'Overview', title: 'Dataset overview', Icon: StorageOutlined, end: true },
  { to: '/assess', label: 'Assess', title: 'Assess an application', Icon: ListAltOutlined },
  { to: '/result', label: 'Result', title: 'Screening result', Icon: SpeedOutlined },
  { to: '/insights', label: 'Insights', title: 'Data insights', Icon: BarChartOutlined },
];

/** Reference screen (S05), shown in the sidebar and as a footer link on small screens. */
export const REFERENCE_ITEM = {
  to: '/states',
  label: 'States and errors',
  title: 'States and errors',
  Icon: GridViewOutlined,
};
