/**
 * Error boundary for lazy-loaded charts: if the chart bundle fails to download or a chart throws
 * while drawing, show a message with Retry instead of a blank page (FR010).
 */
import { Alert, Button } from '@mui/material';
import { Component } from 'react';

import { resetFailedCharts } from './lazy.jsx';

/** Catches render and import errors from its children and offers a retry. */
export default class ChartBoundary extends Component {
  /**
   * @param {object} props Component props.
   * @param {import('react').ReactNode} props.children The lazy chart.
   * @param {string} [props.what] Name used in the message.
   */
  constructor(props) {
    super(props);
    this.state = { failed: false, attempt: 0 };
  }

  /** @returns {{failed: boolean}} State used after a child throws. */
  static getDerivedStateFromError() {
    return { failed: true };
  }

  /** @returns {JSX.Element} The children, or the error message with Retry. */
  render() {
    const { failed, attempt } = this.state;
    const { children, what = 'This chart' } = this.props;
    if (failed) {
      return (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => { resetFailedCharts(); this.setState({ failed: false, attempt: attempt + 1 }); }}>Retry</Button>}>
          {what} could not be shown. Check your connection, then retry.
        </Alert>
      );
    }
    return <div key={attempt}>{children}</div>;
  }
}
