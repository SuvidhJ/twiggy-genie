'use client';
import Markdown from 'react-markdown';
import type { GenieMessage } from '../../src/genie/types.ts';
import { OrderTracker } from './order-tracker.tsx';
import { describeStep, refusalOf } from './trace.ts';
import type { Live } from './use-live.ts';

export function Message({
  message,
  live,
  isRunning,
}: {
  message: GenieMessage;
  live: Live | null;
  isRunning: boolean;
}) {
  const hasTracker = message.parts.some(part => part.type === 'data-order');
  return (
    <article className={`message ${message.role}`} aria-label={message.role === 'user' ? 'You' : 'Genie'}>
      {message.parts.map((part, i) => {
        switch (part.type) {
          case 'text':
            return message.role === 'user' ? (
              <p key={i}>{part.text}</p>
            ) : (
              // The model's words are never trusted as HTML, and may not load pictures or links.
              <div key={i} className="words">
                <Markdown disallowedElements={['img', 'a']} unwrapDisallowed>
                  {part.text}
                </Markdown>
              </div>
            );
          case 'dynamic-tool':
            return <Step key={i} part={part} isRunning={isRunning} />;
          case 'data-step': {
            const { tool, outcome } = part.data;
            const refusal = tool === 'place_order' && outcome !== 'PLACED' && refusalOf({ code: outcome });
            return (
              <p key={i} className={`step ${refusal ? 'refused' : 'done'}`}>
                <span>{describeStep(tool)}</span>
                <b>{refusal || outcome.replaceAll('_', ' ').toLowerCase()}</b>
              </p>
            );
          }
          case 'data-order':
            return <OrderTracker key={i} orderId={part.data.order_id} live={live} />;
          // The tracker says it better, and stays current.
          case 'data-status':
            return hasTracker ? null : (
              <p key={i} className="status">
                {part.data}
              </p>
            );
          default:
            return null;
        }
      })}
    </article>
  );
}

type ToolPart = Extract<GenieMessage['parts'][number], { type: 'dynamic-tool' }>;

/** One line for each tool call. Open it to see exactly what was sent and what came back. */
function Step({ part, isRunning }: { part: ToolPart; isRunning: boolean }) {
  const isDone = part.state.startsWith('output');
  const output = part.state === 'output-available' ? part.output : undefined;
  const refusal = refusalOf(output);
  const state = !isDone
    ? isRunning
      ? 'running'
      : 'stopped'
    : refusal || part.state === 'output-error'
      ? 'refused'
      : 'done';
  return (
    <details className={`step ${state}`}>
      <summary>
        <span>{describeStep(part.toolName, part.input, output)}</span>
        {state !== 'done' && <b>{refusal ?? state}</b>}
      </summary>
      <pre>
        {part.toolName} {JSON.stringify(part.input ?? {}, null, 1)}
        {isDone && `\n→ ${JSON.stringify(output ?? 'stopped', null, 1).slice(0, 3000)}`}
      </pre>
    </details>
  );
}
