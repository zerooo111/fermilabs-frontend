/**
 * Whether a market accepts orders right now, read straight from chain (RWA
 * client note §3; no API). Two accounts per market:
 *
 * - its v5 execution queue, PDA ["execution-queue-v5", group, index]:
 *   byte 73 is `pause_ingress`. While it is 1 the relayer refuses every
 *   intent at commit, cancels included (program error 6077, fee released).
 *   That covers a dark (unlaunched) market, a HALT, a market Fermi closed at
 *   the open-interest cap, and markets 0–2 during the cutover.
 * - its PerpMarket, PDA ["PerpMarket", group, index]: `reduce_only` (set
 *   together with the pause on a dark market) and `min_funding` /
 *   `max_funding`, both zeroed while the underlying is CLOSED.
 *
 * Offsets were checked against the prod accounts of markets 0–2 on
 * 2026-12-15 (mango-v4 0.33.9 IDL layout, PerpMarket discriminator
 * unchanged by the Fermi rename).
 */
import { PublicKey } from '@solana/web3.js';
import { atom } from 'jotai';

export const QUEUE_PAUSE_INGRESS_OFFSET = 73;

/** sha256("account:PerpMarket")[..8] */
const PERP_MARKET_DISCRIMINATOR = [10, 223, 12, 44, 107, 245, 55, 247];
const PERP_MARKET_INDEX_OFFSET = 42; // u16
const PERP_MARKET_MIN_FUNDING_OFFSET = 680; // I80F48, 16 bytes
const PERP_MARKET_MAX_FUNDING_OFFSET = 696; // I80F48, 16 bytes
const PERP_MARKET_REDUCE_ONLY_OFFSET = 872; // u8

export function deriveExecutionQueueV5Address(
  programId: string,
  group: string,
  marketIndex: number
): PublicKey {
  return PublicKey.findProgramAddressSync(
    [
      new TextEncoder().encode('execution-queue-v5'),
      new PublicKey(group).toBytes(),
      u16(marketIndex),
    ],
    new PublicKey(programId)
  )[0];
}

export function derivePerpMarketAddress(
  programId: string,
  group: string,
  marketIndex: number
): PublicKey {
  return PublicKey.findProgramAddressSync(
    [new TextEncoder().encode('PerpMarket'), new PublicKey(group).toBytes(), u16(marketIndex)],
    new PublicKey(programId)
  )[0];
}

function u16(value: number): Uint8Array {
  const bytes = new Uint8Array(2);
  new DataView(bytes.buffer).setUint16(0, value, true);
  return bytes;
}

/** The queue's `pause_ingress`, or null if the account is missing or too short. */
export function decodeQueuePauseIngress(data: Uint8Array | null | undefined): boolean | null {
  if (!data || data.length <= QUEUE_PAUSE_INGRESS_OFFSET) return null;
  return data[QUEUE_PAUSE_INGRESS_OFFSET] !== 0;
}

export interface PerpMarketFlags {
  reduceOnly: boolean;
  /** min_funding == max_funding == 0: the underlying is CLOSED. */
  fundingZero: boolean;
}

/** A PerpMarket's flags, or null unless it is the PerpMarket for `marketIndex`. */
export function decodePerpMarketFlags(
  data: Uint8Array | null | undefined,
  marketIndex: number
): PerpMarketFlags | null {
  if (!data || data.length <= PERP_MARKET_REDUCE_ONLY_OFFSET) return null;
  if (!PERP_MARKET_DISCRIMINATOR.every((b, i) => data[i] === b)) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (view.getUint16(PERP_MARKET_INDEX_OFFSET, true) !== marketIndex) return null;
  const isZero = (offset: number) => data.subarray(offset, offset + 16).every(b => b === 0);
  return {
    reduceOnly: data[PERP_MARKET_REDUCE_ONLY_OFFSET] !== 0,
    fundingZero: isZero(PERP_MARKET_MIN_FUNDING_OFFSET) && isZero(PERP_MARKET_MAX_FUNDING_OFFSET),
  };
}

/**
 * - `dark`: created, not launched (paused + reduce-only). "Opening soon".
 * - `paused`: intake paused on a live market (HALT, OI cap, maintenance).
 * - `closed`: the underlying is closed; trading goes on in the price band.
 * - `open`: trading normally.
 * - `unknown`: not read yet, or the read failed. The UI stays usable.
 */
export type MarketTradingStatus = 'unknown' | 'open' | 'closed' | 'paused' | 'dark';

export interface MarketTradingState {
  status: MarketTradingStatus;
  /** Set on a live market while `reduce_only` is on (emergencies only). */
  reduceOnly: boolean;
}

export const UNKNOWN_TRADING_STATE: MarketTradingState = { status: 'unknown', reduceOnly: false };

export function deriveTradingState(input: {
  pauseIngress: boolean | null;
  flags: PerpMarketFlags | null;
  /** Only RWA markets have a CLOSED regime. */
  hasSessions: boolean;
}): MarketTradingState {
  const { pauseIngress, flags, hasSessions } = input;
  if (pauseIngress === null) return UNKNOWN_TRADING_STATE;
  const reduceOnly = flags?.reduceOnly ?? false;
  if (pauseIngress) {
    return { status: reduceOnly ? 'dark' : 'paused', reduceOnly };
  }
  if (hasSessions && flags?.fundingZero) return { status: 'closed', reduceOnly };
  return { status: 'open', reduceOnly };
}

/** Order entry and cancels are refused on chain in these states. */
// Only markets that haven't launched lock the ticket. A paused live market
// (HALT, OI cap, a cutover) keeps order entry and cancels on: the relayer
// refuses what it can't take and the fee is released.
export function isIntakeBlocked(status: MarketTradingStatus): boolean {
  return status === 'dark';
}

/** Why order entry and cancels are off, in the trader's terms, or null if they are on. */
export function intakeBlockedReason(status: MarketTradingStatus): string | null {
  if (status === 'dark') return 'This market opens soon. Trading starts at launch.';
  return null;
}

/** Per market id (the harness market index as a string). */
export const marketTradingStatesAtom = atom<Record<string, MarketTradingState>>({});
