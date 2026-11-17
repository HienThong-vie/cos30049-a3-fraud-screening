/**
 * "Download PNG" button for a chart panel (T06, NFR005). It gives keyboard and screen-reader
 * users the same export as the Plotly modebar camera icon, which is hard to reach by keyboard.
 * It lives only in the lazily loaded chart chunks, so it adds nothing to the first page load.
 */
import { ImageOutlined } from '@mui/icons-material';
import { Button } from '@mui/material';
import Plotly from 'plotly.js-basic-dist-min';
import { useState } from 'react';

import { pngFileName } from './chartTheme.js';

/**
 * Save the first Plotly graph inside `containerRef` as a PNG.
 *
 * @param {object} props
 * @param {{current: HTMLElement|null}} props.containerRef Element that contains the plot.
 * @param {string} props.name Short chart name used in the file name.
 * @returns {JSX.Element} The button.
 */
export default function DownloadPngButton({ containerRef, name }) {
  const [failed, setFailed] = useState(false);

  /** Find the plot element and ask Plotly to download it at 2x. */
  const download = async () => {
    const graph = containerRef.current?.querySelector('.js-plotly-plot');
    if (!graph) return;
    try {
      await Plotly.downloadImage(graph, { format: 'png', scale: 2, filename: pngFileName(name) });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };

  return (
    <Button
      size="small"
      variant="outlined"
      startIcon={<ImageOutlined />}
      onClick={download}
      color={failed ? 'error' : 'primary'}
      // Name starts with the visible text (WCAG 2.5.3); the chart name is added after it.
      aria-label={`${failed ? 'Download failed, retry' : 'Download PNG'}: ${name.replace(/-/g, ' ')} chart`}
    >
      {failed ? 'Download failed, retry' : 'Download PNG'}
    </Button>
  );
}
