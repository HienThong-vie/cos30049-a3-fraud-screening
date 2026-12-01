/**
 * Assistant page (T16, K09, D4, FR009, OOS03, NFR004). The assistant gets a page of its own:
 * a reading column with topic cards before the first question, the conversation shared with
 * the rest of the app, and the composer pinned to the bottom. When a result was opened earlier
 * in this session, its five-field summary is offered as context and can be dropped.
 */
import { Link } from 'react-router-dom';

import ChatPanel, { ModeLine } from '../components/chat/ChatPanel.jsx';
import { ArrowRight } from '../components/icons.js';
import useAssistant from '../hooks/useAssistant.js';
import { clearLastResult, useLastResult } from '../utils/currentResult.js';

/**
 * @returns {JSX.Element} The assistant page.
 */
export default function AssistantPage() {
  const assistant = useAssistant();
  const last = useLastResult();
  const fraudlm = assistant?.fraudlm ?? 'off';
  const started = (assistant?.chat.messages.length ?? 0) > 0 || assistant?.chat.busy;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <header className="animate-rise flex flex-col gap-4 pt-4 sm:pt-8">
        <p className="type-eyebrow text-muted-foreground">Assistant</p>
        {/* Once a conversation starts the header shrinks, so the answers sit higher on the screen. */}
        <h1 tabIndex={-1} className={started ? 'type-display text-3xl outline-none' : 'type-display text-[2.5rem] outline-none sm:text-[3.25rem]'}>
          {started ? 'Your conversation' : 'What would you like to know?'}
        </h1>
        <p className={started ? 'max-w-2xl text-ui text-muted-foreground' : 'max-w-2xl text-base leading-7 text-ink-2'}>
          {started
            ? 'Answers explain and support your review; they never approve or reject an application.'
            : 'Ask how the tool works, what a result means or how the model performs. Answers explain and support your review; they never approve or reject an application. Age, income and employment status are not model inputs and are never given as reasons.'}
        </p>
        <ModeLine fraudlm={fraudlm} compact={started} />
        {!last && (
          <p className="text-ui text-muted-foreground">
            To ask about a specific case,{' '}
            <Link to="/assess" className="inline-flex items-center gap-1 text-foreground underline decoration-line-strong underline-offset-4 hover:decoration-foreground">
              check an application
              <ArrowRight aria-hidden className="size-3.5" />
            </Link>{' '}
            first. Its result is then offered here.
          </p>
        )}
      </header>
      {assistant ? (
        <ChatPanel chat={assistant.chat} result={last} fraudlm={fraudlm} variant="page" onClearResult={clearLastResult} />
      ) : null}
    </div>
  );
}
