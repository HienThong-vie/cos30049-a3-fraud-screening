/**
 * S01 Dataset overview (FR006). Placeholder structure; the fact strip, month chart and model
 * card are filled by later tasks (T03, K08).
 */
import { ArrowForwardOutlined } from '@mui/icons-material';
import { Box, Button } from '@mui/material';
import { Link } from 'react-router-dom';

import PageHeader from '../components/PageHeader.jsx';
import Placeholder from '../components/Placeholder.jsx';

/**
 * @returns {JSX.Element} The overview page.
 */
export default function OverviewPage() {
  return (
    <>
      <PageHeader
        title="Dataset overview"
        description="BAF Base, a synthetic set of bank account applications. Check how the data and the model behave before you assess an application."
        action={
          <Button component={Link} to="/assess" variant="contained" endIcon={<ArrowForwardOutlined />}>
            Assess an application
          </Button>
        }
      />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1.5fr 1fr' } }}>
        <Placeholder title="Fraud rate by month" task="the chart tasks (T03)" />
        <Placeholder title="About the data" task="the overview content" />
        <Placeholder title="The model" task="the model card view" />
        <Placeholder title="Limits to keep in mind" task="the overview content" />
      </Box>
    </>
  );
}
