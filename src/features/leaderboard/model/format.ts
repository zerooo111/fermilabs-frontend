const DAY = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** "Sunday 6 Dec", in UTC like the points epochs. */
export const dateUtcShort = (ms: number) => DAY.format(ms).replace(',', '');
