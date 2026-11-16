/**
 * Plotly chart component built with the react-plotly.js factory and the basic Plotly bundle.
 *
 * The basic bundle (scatter, bar, pie) keeps the download far smaller than full Plotly while still
 * giving zoom, tooltips, legend toggling and PNG export (decision D6). Chart components import
 * this module instead of 'react-plotly.js' directly so the full bundle is never pulled in.
 */
import Plotly from 'plotly.js-basic-dist-min';
import createPlotlyComponent from 'react-plotly.js/factory';

const Plot = createPlotlyComponent(Plotly);

export default Plot;
