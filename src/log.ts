// One line of JSON for each request and each tool call, for the host's log. Never what a user wrote, and never a token.
export function log(fields: Record<string, unknown>) {
  if (process.env.NODE_ENV === 'production') console.log(JSON.stringify({ at: new Date().toISOString(), ...fields }));
}
export const since = (start: number) => Math.round(performance.now() - start);
