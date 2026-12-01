/**
 * Tests for the Assess form (K07): schema-driven fields, validation, "Not recorded", samples,
 * 422 mapping, schema-fetch error with retry, and the request body (FR001-FR003, FR010).
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { predict } from '../api/predict.js';
import { getSchema } from '../api/schema.js';
import samples from '../data/sampleApplications.json';
import schema from '../test/schemaFixture.json';
import { clearDraft } from '../utils/draftStore.js';
import AssessPage from './AssessPage.jsx';

vi.mock('../api/schema.js', () => ({ getSchema: vi.fn() }));
vi.mock('../api/predict.js', () => ({ predict: vi.fn() }));

/** Stand-in for the result page: shows what arrived in router state. */
function ResultProbe() {
  const { state } = useLocation();
  return <p>Result score {state?.result?.score}</p>;
}

/** Render the page with a /result route to observe navigation. */
function setup() {
  render(
      <MemoryRouter initialEntries={['/assess']}>
        <Routes>
          <Route path="/assess" element={<AssessPage />} />
          <Route path="/result" element={<ResultProbe />} />
        </Routes>
      </MemoryRouter>,
  );
}

/** Open every collapsed section so all fields are visible. */
async function openAll(user) {
  for (const s of schema.sections) {
    const header = document.getElementById(`section-${s.id}-header`);
    if (header.getAttribute('aria-expanded') !== 'true') await user.click(header);
  }
}

beforeEach(() => {
  clearDraft();
  vi.mocked(getSchema).mockReset().mockResolvedValue(schema);
  vi.mocked(predict).mockReset();
});

describe('Assess form', () => {
  it('renders all 26 schema fields in their sections and no protected fields', async () => {
    setup();
    await screen.findByRole('heading', { name: 'Applicant' });
    expect(schema.fields).toHaveLength(26);
    for (const s of schema.sections) {
      expect(screen.getByRole('heading', { name: s.title })).toBeInTheDocument();
    }
    for (const f of schema.fields) {
      expect(document.getElementById(`field-${f.name}`)).not.toBeNull();
    }
    expect(screen.queryByText(/customer age|income|employment/i)).toBeNull();
    // Six nullable fields carry the checkbox (Radix renders it as a button with role="checkbox").
    expect(document.querySelectorAll('button[role="checkbox"]')).toHaveLength(6);
  });

  it('shows a field-specific range message on blur and clears it when fixed', async () => {
    const user = userEvent.setup();
    setup();
    const input = await screen.findByLabelText('Internal credit risk score');
    await user.type(input, '999');
    await user.tab();
    expect(await screen.findByText(/Must be from -170 to 389\. You entered 999\./)).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, '100');
    await waitFor(() => expect(screen.queryByText(/You entered 999/)).toBeNull());
  });

  it('does not flag an untouched empty field and rejects a fraction in a whole-number field', async () => {
    const user = userEvent.setup();
    setup();
    const input = await screen.findByLabelText('Internal credit risk score');
    input.focus();
    await user.tab();
    expect(screen.queryByText(/Required/)).toBeNull();
    await user.type(input, '12.5');
    await user.tab();
    expect(await screen.findByText(/Must be a whole number from -170 to 389\. You entered 12\.5\./)).toBeInTheDocument();
  });

  it('"Not recorded" disables the input and the request sends null', async () => {
    const user = userEvent.setup();
    vi.mocked(predict).mockResolvedValue({ score: 0.1, label: 'Below review threshold' });
    setup();
    await screen.findByRole('heading', { name: 'Applicant' });
    await user.selectOptions(screen.getByLabelText('More reference cases'), 'V01');
    await openAll(user);
    await user.click(screen.getByRole('checkbox', { name: 'Months at current address: not recorded' }));
    expect(screen.getByLabelText('Months at current address')).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Get model score' }));
    await waitFor(() => expect(predict).toHaveBeenCalled());
    const [application, budget] = vi.mocked(predict).mock.calls[0];
    expect(application.current_address_months_count).toBeNull();
    expect(Object.keys(application)).toHaveLength(26);
    expect(budget).toBe(0.05);
    expect(await screen.findByText(/Result score 0.1/)).toBeInTheDocument();
  });

  it('loads a sample into all fields and sends the 1% budget when chosen', async () => {
    const user = userEvent.setup();
    vi.mocked(predict).mockResolvedValue({ score: 0.9 });
    setup();
    await screen.findByRole('heading', { name: 'Applicant' });
    await user.click(screen.getByRole('button', { name: /High-risk profile/ }));
    expect(screen.getByRole('button', { name: /High-risk profile/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('26/26')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: '1% FPR budget' }));
    await user.click(screen.getByRole('button', { name: 'Get model score' }));
    await waitFor(() => expect(predict).toHaveBeenCalled());
    expect(vi.mocked(predict).mock.calls[0][1]).toBe(0.01);
  });

  it('blocks submit with an error summary that links to the first invalid field', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByRole('heading', { name: 'Applicant' });
    await user.click(screen.getByRole('button', { name: 'Get model score' }));
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(/Fix 26 fields before you submit/)).toBeInTheDocument();
    expect(predict).not.toHaveBeenCalled();
    await user.click(within(alert).getByRole('link', { name: /Applicant: .*Housing category/ }));
    await waitFor(() => expect(document.activeElement).toBe(document.getElementById('field-housing_status')));
  });

  it('maps 422 locations back onto fields and keeps the values', async () => {
    const user = userEvent.setup();
    vi.mocked(predict).mockRejectedValue({
      kind: 'validation',
      status: 422,
      message: 'rejected',
      issues: [{ field: 'zip_count_4w', message: 'zip_count_4w must be a whole number between 1 and 6700.' }],
    });
    setup();
    await screen.findByRole('heading', { name: 'Applicant' });
    await user.selectOptions(screen.getByLabelText('More reference cases'), 'V01');
    await user.click(screen.getByRole('button', { name: 'Get model score' }));
    expect(await screen.findByText(/The service rejected 1 field\. Nothing was scored\./)).toBeInTheDocument();
    await openAll(user);
    // Once in the summary and once inline under the field.
    expect(screen.getAllByText(/zip_count_4w must be a whole number between 1 and 6700\./).length).toBeGreaterThan(1);
    expect(screen.getByLabelText('Internal credit risk score')).toHaveValue(String(samples[0].application.credit_risk_score));
  });

  it('shows a retry notice for a service error, keeps entries, and retry succeeds', async () => {
    const user = userEvent.setup();
    vi.mocked(predict)
      .mockRejectedValueOnce({ kind: 'network', status: null, message: 'x', issues: [] })
      .mockResolvedValueOnce({ score: 0.2 });
    setup();
    await screen.findByRole('heading', { name: 'Applicant' });
    await user.selectOptions(screen.getByLabelText('More reference cases'), 'V01');
    await user.click(screen.getByRole('button', { name: 'Get model score' }));
    expect(await screen.findByText('Service not reachable')).toBeInTheDocument();
    expect(screen.getByText(/Your entries are kept/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Retry/ }));
    expect(await screen.findByText(/Result score 0.2/)).toBeInTheDocument();
  });

  it('shows loading, then an error with Retry when the schema fails, then the form', async () => {
    const user = userEvent.setup();
    vi.mocked(getSchema).mockRejectedValueOnce({ kind: 'network', status: null, message: 'x', issues: [] });
    setup();
    expect(screen.getByLabelText('Loading the form')).toBeInTheDocument();
    expect(await screen.findByText('Service not reachable')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Retry/ }));
    expect(await screen.findByRole('heading', { name: 'Applicant' })).toBeInTheDocument();
    expect(getSchema).toHaveBeenCalledTimes(2);
  });
});
