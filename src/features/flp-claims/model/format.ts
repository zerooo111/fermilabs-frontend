/** `1699.108839` → `1,699.108839`, keeping the decimals the gateway sent. */
export function groupAmount(amount: string): string {
  const [int, frac] = amount.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac === undefined ? grouped : `${grouped}.${frac}`;
}

/** `27 Dec 2026, 18:06 UTC` */
export function dateTimeUtc(at: string | number): string {
  const text = new Date(at).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  });
  return `${text} UTC`;
}
