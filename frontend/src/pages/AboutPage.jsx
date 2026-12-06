/**
 * About and credits (T20): what the project is, the five team members with their roles, and the
 * Harvard credits for everything the app uses that the team did not make, each with what it is
 * used for. Static content only, so the page works even when the service is down.
 */
import PageHeader from '../components/PageHeader.jsx';
import Section from '../components/PageSection.jsx';
import { CREDITS, TEAM } from '../data/about.js';

/** One member: photo, name and role; a row on phones, a column from 640 px. */
function Member({ name, role, photo }) {
  return (
    <li className="flex items-center gap-4 rounded-2xl border bg-card p-4 sm:flex-col sm:p-6 sm:text-center">
      <img
        src={photo}
        alt={`Profile picture of ${name}`}
        width={112}
        height={112}
        decoding="async"
        className="size-20 shrink-0 rounded-full border object-cover sm:size-28"
      />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-semibold">{name}</p>
        <p className="text-ui text-ink-2">{role}</p>
      </div>
    </li>
  );
}

/** One reference: Harvard text with the title in italics, its link, then what the app uses it for. */
function Credit({ lead, italic, tail, url, use }) {
  return (
    <li className="flex flex-col gap-1.5 border-t py-4 first:border-t-0 first:pt-0">
      <p className="text-ui leading-6">
        {lead} <cite>{italic}</cite>{tail}
        {url && (
          <>
            {' '}
            {/* Why anywhere: long URLs must wrap at 360 px instead of scrolling the page sideways. */}
            <a href={url} className="text-ink-2 underline decoration-line-strong underline-offset-4 [overflow-wrap:anywhere] hover:decoration-foreground">
              {url}
            </a>
          </>
        )}
      </p>
      <p className="text-xs text-muted-foreground">Used for: {use}</p>
    </li>
  );
}

/** The About page. */
export default function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="About"
        title="The team, and the work this app stands on"
        description="Bank Account Opening Fraud Screening is the COS30049 Computing Technology Innovation Project of group COS30049.2-1 at Swinburne University of Technology Vietnam, Ho Chi Minh City, with Mr Hoang (Arthur) Nguyen as tutor. It is coursework built on synthetic data."
      />
      <div className="flex flex-col gap-20">
        <Section id="team" index={1} title="The team" intro="Five members. Each led part of the work, and another member reviewed it.">
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {TEAM.map((m) => <Member key={m.name} {...m} />)}
          </ul>
        </Section>

        <Section
          id="credits"
          index={2}
          title="Credits and references"
          intro="Everything the app uses that the team did not make, in Harvard style. Each entry says what it is used for; licences are named where they set conditions."
        >
          <div className="flex flex-col gap-10">
            {CREDITS.map((group) => (
              <section key={group.id} aria-labelledby={`credits-${group.id}`} className="grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
                <h3 id={`credits-${group.id}`} className="text-lg font-semibold tracking-[-0.01em]">{group.title}</h3>
                <ol className="flex min-w-0 flex-col">
                  {group.items.map((c) => <Credit key={c.lead + c.italic} {...c} />)}
                </ol>
              </section>
            ))}
          </div>
        </Section>
      </div>
    </>
  );
}
