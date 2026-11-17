/**
 * Small table of S01 giving applications, confirmed fraud and fraud rate for the development
 * and test months (FR006). Totals come from the monthly stats response.
 */
import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material';

import ScrollHint from './ScrollHint.jsx';
import { MONO } from '../../theme/tokens.js';
import { fmtInt, fmtPercent } from '../../utils/overviewStats.js';

/**
 * @param {{totals: object}} props Result of summariseMonthlyTotals.
 * @returns {JSX.Element} The table.
 */
export default function PeriodTable({ totals }) {
  const rows = [
    ['Development', totals.devRange, totals.dev],
    ['Test', totals.testRange, totals.test],
  ];
  return (
    <>
    <TableContainer tabIndex={0} role="region" aria-label="Applications and fraud by period, scrollable">
      <Table size="small" aria-label="Applications and fraud by period" sx={{ minWidth: 460 }}>
        <TableHead>
          <TableRow>
            {['Period', 'Months', 'Applications', 'Confirmed fraud', 'Fraud rate'].map((h) => (
              <TableCell key={h} align={h === 'Period' || h === 'Months' ? 'left' : 'right'}>{h}</TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map(([name, r, t]) => (
            <TableRow key={name}>
              <TableCell component="th" scope="row">{name}</TableCell>
              <TableCell>{r[0]}{'–'}{r[1]}</TableCell>
              <TableCell align="right" sx={{ fontFamily: MONO }}>{fmtInt(t.n)}</TableCell>
              <TableCell align="right" sx={{ fontFamily: MONO }}>{fmtInt(t.frauds)}</TableCell>
              <TableCell align="right" sx={{ fontFamily: MONO }}>{fmtPercent(t.ratePct)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
    <ScrollHint />
    </>
  );
}
