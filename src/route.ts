// Wraps an API route: when something breaks, the caller gets a plain "try again" and the details stay in our log.
export type Handler = (request: Request) => Promise<Response>;

export const route = (handler: Handler): Handler => async request => {
  try {
    return await handler(request);
  } catch (error) {
    console.error(`${request.method} ${new URL(request.url).pathname} failed:`, error);
    return Response.json(
      { error: 'The service is briefly unavailable. Try again in a few seconds.' },
      { status: 503, headers: { 'retry-after': '3' } });
  }
};
