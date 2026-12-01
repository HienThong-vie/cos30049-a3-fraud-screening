/**
 * S02 Check an application (FR001-FR003, FR010, NFR004, NFR005, T16). Starts with "Start from an
 * example" so nobody has to invent 26 values, then builds the sectioned form from GET
 * /api/schema with a progress list beside it and a sticky submit bar. It validates on blur and
 * on submit with the same rules and posts to /api/predict. Form values live in component state
 * only.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { predict } from '../api/predict.js';
import ErrorNotice from '../components/ErrorNotice.jsx';
import ErrorSummary from '../components/assess/ErrorSummary.jsx';
import ExampleBar from '../components/assess/ExampleBar.jsx';
import SamplePanel from '../components/assess/SamplePanel.jsx';
import SectionAccordion from '../components/assess/SectionAccordion.jsx';
import SubmitBar from '../components/assess/SubmitBar.jsx';
import PageHeader from '../components/PageHeader.jsx';
import samples from '../data/sampleApplications.json';
import useAssessForm from '../hooks/useAssessForm.js';
import useSchema from '../hooks/useSchema.js';
import useToast from '../hooks/useToast.js';
import { Button } from '../components/ui/button.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';
import { summaryText } from '../utils/validation.js';

/** Milliseconds before the "still working" message replaces the normal busy text. */
const SLOW_MS = 3000;

/**
 * Loading placeholder shown while the schema is fetched.
 *
 * @returns {JSX.Element} Skeleton blocks shaped like the form.
 */
function FormSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading the form" className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
      <Skeleton className="h-64 rounded-xl max-lg:hidden" />
      <div className="flex flex-col gap-3">
        {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
      </div>
    </div>
  );
}

/**
 * @returns {JSX.Element} The assess page.
 */
export default function AssessPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { status, schema, error: schemaError, retry: retrySchema } = useSchema();
  const fields = useMemo(() => schema?.fields ?? [], [schema]);
  const sections = useMemo(() => schema?.sections ?? [], [schema]);
  const form = useAssessForm(fields);

  const [open, setOpen] = useState({});
  const [summary, setSummary] = useState(null); // null | {title, general: string[]}
  const [submitting, setSubmitting] = useState(false);
  const [slow, setSlow] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [announce, setAnnounce] = useState('');
  const [loaded, setLoaded] = useState(null);
  const summaryRef = useRef(null);
  const abortRef = useRef(null);

  const errors = useMemo(() => ({ ...form.serverErrors, ...form.errors }), [form.serverErrors, form.errors]);
  const byName = useMemo(() => Object.fromEntries(fields.map((f) => [f.name, f])), [fields]);
  const sectionOf = useMemo(() => Object.fromEntries(sections.map((s) => [s.id, s])), [sections]);

  // Cancel any request still running when the page is left.
  useEffect(() => () => abortRef.current?.abort(), []);

  // Move focus to the summary whenever a new one is raised.
  useEffect(() => {
    if (summary) summaryRef.current?.focus();
  }, [summary]);

  // Show the "still working" text only after SLOW_MS.
  useEffect(() => {
    if (!submitting) return undefined;
    const t = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(t);
  }, [submitting]);

  /** Open the section of a field and focus the field. */
  const jump = useCallback((name) => {
    const f = byName[name];
    if (f) setOpen((o) => ({ ...o, [f.section]: true }));
    // Wait a frame so a collapsed section is rendered visible before focusing.
    requestAnimationFrame(() => {
      const el = document.getElementById(`field-${name}`);
      el?.focus();
      el?.scrollIntoView?.({ block: 'center' });
    });
  }, [byName]);

  const navToSection = useCallback((id) => {
    setOpen((o) => ({ ...o, [id]: true }));
    requestAnimationFrame(() => document.getElementById(`section-${id}-header`)?.scrollIntoView?.({ block: 'start' }));
  }, []);

  /** Open every section that holds an error. */
  const openErrorSections = useCallback((names) => {
    setOpen((o) => {
      const next = { ...o };
      names.forEach((n) => { if (byName[n]) next[byName[n].section] = true; });
      return next;
    });
  }, [byName]);

  /** Send the form to the service. */
  const send = useCallback(async () => {
    setSubmitError(null);
    setSlow(false);
    setSubmitting(true);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const result = await predict(form.buildPayload(), form.budget, { signal: controller.signal });
      toast('Application scored.');
      navigate('/result', { state: { result, fprBudget: form.budget } });
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err.kind === 'validation') {
        const mapped = {};
        const general = [];
        err.issues.forEach((i) => {
          if (i.field && byName[i.field]) mapped[i.field] = i.message;
          else general.push(i.message);
        });
        form.setServerErrors(mapped);
        openErrorSections(Object.keys(mapped));
        const n = Object.keys(mapped).length + general.length;
        setSummary({ title: `The service rejected ${n} field${n === 1 ? '' : 's'}. Nothing was scored.`, general, tick: Date.now() });
      } else {
        setSubmitError(err);
      }
    } finally {
      if (abortRef.current === controller) setSubmitting(false);
    }
  }, [form, byName, navigate, openErrorSections, toast]);

  /** Validate, then send. */
  const onSubmit = useCallback((e) => {
    e?.preventDefault();
    if (submitting) return;
    const found = form.validateForm();
    const names = Object.keys(found);
    if (names.length) {
      openErrorSections(names);
      setSummary({ title: `Fix ${names.length} field${names.length === 1 ? '' : 's'} before you submit`, general: [], tick: Date.now() });
      return;
    }
    setSummary(null);
    send();
  }, [form, submitting, openErrorSections, send]);

  const onSample = useCallback((id) => {
    const s = samples.find((x) => x.id === id);
    if (!s) return;
    form.loadApplication(s.application);
    setLoaded(id);
    setSummary(null);
    setSubmitError(null);
    setAnnounce(`Sample ${id} loaded. All 26 fields filled.`);
  }, [form]);

  const onClear = useCallback(() => {
    form.clear();
    setLoaded(null);
    setSummary(null);
    setSubmitError(null);
    setAnnounce('Form cleared.');
  }, [form]);

  // Summary items in schema order, plus general messages.
  const summaryItems = useMemo(() => {
    if (!summary) return [];
    const items = fields
      .filter((f) => errors[f.name])
      .map((f) => ({
        name: f.name,
        text: `${sectionOf[f.section]?.title ?? ''}: ${form.errors[f.name] ? summaryText(f.label, errors[f.name]) : errors[f.name]}`,
      }));
    return [...items, ...summary.general.map((text) => ({ name: null, text }))];
  }, [summary, fields, errors, sectionOf, form.errors]);

  const doneBySection = (id) => fields.filter((f) => f.section === id
    && ((f.nullable && form.notRecorded[f.name]) || (form.values[f.name] ?? '').trim() !== '')).length;

  const nav = sections.map((s) => {
    const inSection = fields.filter((f) => f.section === s.id);
    const bad = inSection.filter((f) => errors[f.name]).length;
    const done = doneBySection(s.id);
    return {
      id: s.id, title: s.title, bad: bad > 0, complete: !bad && done === inSection.length, status: bad ? `${bad} to fix` : `${done}/${inSection.length}`,
    };
  });

  const handlers = { onChange: form.setValue, onBlur: form.blurField, onNotRecorded: form.setNotRecorded };

  let body;
  if (status === 'loading') {
    body = <FormSkeleton />;
  } else if (status === 'error') {
    body = <ErrorNotice error={schemaError} what="load the form" onRetry={retrySchema} />;
  } else if (!fields.length) {
    body = (
      <ErrorNotice
        error={{ kind: 'unknown', message: 'The service returned no fields.' }}
        what="build the form, because the service sent no fields"
        onRetry={retrySchema}
      />
    );
  } else {
    body = (
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-12">
        <SamplePanel filled={form.filled} total={fields.length} nav={nav} onNav={navToSection} />
        <form noValidate onSubmit={onSubmit} aria-busy={submitting} className="flex min-w-0 flex-col gap-6">
          <ExampleBar samples={samples} onSample={onSample} loaded={loaded} disabled={submitting} />
          {summary && summaryItems.length > 0 && (
            <ErrorSummary key={summary.tick} ref={summaryRef} title={summary.title} items={summaryItems} onJump={jump} />
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-ui text-muted-foreground">Open a section to see and change its fields.</p>
            <div className="flex gap-1">
              <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(Object.fromEntries(sections.map((s) => [s.id, true])))}>
                Open all
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(Object.fromEntries(sections.map((s) => [s.id, false])))}>
                Close all
              </Button>
            </div>
          </div>
          {/* All five sections share one panel, separated by hairlines. */}
          <div className="-mt-3 overflow-hidden rounded-2xl border bg-card">
          {sections.map((s, i) => (
            <SectionAccordion
              key={s.id}
              index={i}
              section={s}
              fields={fields.filter((f) => f.section === s.id)}
              expanded={open[s.id] ?? s.id === sections[0].id}
              onToggle={(isOpen) => setOpen((o) => ({ ...o, [s.id]: isOpen }))}
              values={form.values}
              notRecorded={form.notRecorded}
              errors={errors}
              done={doneBySection(s.id)}
              disabled={submitting}
              handlers={handlers}
            />
          ))}
          </div>
          {submitError && (
            <ErrorNotice error={submitError} what="score this application" onRetry={send} note="Your entries are kept." />
          )}
          <SubmitBar
            budget={form.budget}
            onBudget={form.setBudget}
            submitting={submitting}
            slow={slow}
            onClear={onClear}
            filled={form.filled}
            total={fields.length}
          />
        </form>
      </div>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Check an application"
        title="Describe the application"
        description="Start from an example and change what you like, or fill in the 26 details yourself. Each value is checked as you leave the field and again by the service. Use synthetic values only; nothing you enter is stored."
      />
      <p role="status" aria-live="polite" className="sr-only">{announce}</p>
      {body}
    </>
  );
}
