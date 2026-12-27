/**
 * Maintenance mode, until further notice (2026-12-28). While on, the app shows
 * a bar above every page and a loading placeholder instead of the trading and
 * vault pages, and sends no order intents or FLP vault transactions. Set to
 * false to reopen.
 *
 * This only locks the app: the relayer and the on-chain programs still accept
 * intents sent to them directly.
 */
export const MAINTENANCE_MODE: boolean = true;

export const MAINTENANCE_BANNER =
  'Fermi is under maintenance. Trading and the FLP vault are paused until further notice.';
export const MAINTENANCE_TRADING_REASON = 'Trading is paused for maintenance.';
export const MAINTENANCE_VAULT_REASON = 'The FLP vault is paused for maintenance.';
