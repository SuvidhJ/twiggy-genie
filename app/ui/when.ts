const IN_INDIA = { timeZone: 'Asia/Kolkata' } as const;

/** The clock time some minutes from now, such as "7:45 pm". */
export const clockIn = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toLocaleTimeString('en-IN', {
    ...IN_INDIA,
    hour: 'numeric',
    minute: '2-digit',
  });

/** Such as "Sat, 26 Dec, 7:45 pm". */
export const dayAndTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    ...IN_INDIA,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
