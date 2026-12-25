// Models fail in many ways, and several leave a blank reply without any error. This makes sure the user always
// reads something true.
import type { UIMessageChunk } from 'ai';
import type { Trouble } from './lines.ts';

type Options = {
  /** Words for what went wrong. It looks at the cart first. */
  explain: (why: Trouble) => Promise<string>;
  /** The user pressed Stop: silence is then what they asked for. */
  isStopped: () => boolean;
};

export function guardReply(stream: ReadableStream<UIMessageChunk>, { explain, isStopped }: Options) {
  let openText: string | null = null;
  let lastText = ''; // since the last tool call: a reply must say something after its tools
  let explained = 0;
  let finished = false;
  const closed = new Set<string>();

  type Out = TransformStreamDefaultController<UIMessageChunk>;
  async function sayTrouble(why: Trouble, out: Out) {
    if (openText) {
      out.enqueue({ type: 'text-end', id: openText });
      closed.add(openText);
      openText = null;
    }
    const id = `trouble-${++explained}`;
    out.enqueue({ type: 'text-start', id });
    out.enqueue({ type: 'text-delta', id, delta: await explain(why) });
    out.enqueue({ type: 'text-end', id });
  }
  const sayIfBlank = async (out: Out) => {
    if (!explained && !lastText.trim() && !isStopped()) await sayTrouble('empty', out);
  };

  return stream.pipeThrough(
    new TransformStream<UIMessageChunk, UIMessageChunk>({
      async transform(chunk, out) {
        switch (chunk.type) {
          case 'text-start':
            openText = chunk.id;
            break;
          case 'text-delta':
            if (closed.has(chunk.id)) return;
            lastText += chunk.delta;
            break;
          case 'text-end':
            if (closed.has(chunk.id)) return;
            openText = null;
            break;
          case 'tool-output-available':
          case 'tool-output-error':
            lastText = '';
            break;
          case 'error':
            return sayTrouble(chunk.errorText as Trouble, out);
          case 'abort': // the user's Stop, or one of our time limits
            if (!isStopped()) return sayTrouble('failed', out);
            break;
          case 'finish':
            await sayIfBlank(out);
            finished = true;
        }
        out.enqueue(chunk);
      },
      async flush(out) {
        if (finished) return;
        await sayIfBlank(out);
        out.enqueue({ type: 'finish', finishReason: 'error' });
      },
    }),
  );
}
