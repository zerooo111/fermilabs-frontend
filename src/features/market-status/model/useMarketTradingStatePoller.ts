/**
 * Polls every market's v5 queue and PerpMarket in one
 * `getMultipleAccountsInfo` call and writes the derived trading state to
 * `marketTradingStatesAtom` (see entities/market/trading-state.ts). Mount once,
 * on the trading page.
 *
 * Both addresses are PDAs of (program, group, market index), so a market the
 * gateway lists is covered even before `/config` knows about it.
 */
import { useEffect, useMemo } from 'react';
import { useConnection } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { useQuery } from '@tanstack/react-query';
import { useAtomValue, useSetAtom } from 'jotai';
import {
  decodePerpMarketFlags,
  decodeQueuePauseIngress,
  deriveExecutionQueueV5Address,
  derivePerpMarketAddress,
  deriveTradingState,
  marketsAtom,
  marketTradingStatesAtom,
  rwaCalendarOf,
  type MarketTradingState,
} from '@/entities/market';
import { serverConfigAtom } from '@/entities/server';
import { config } from '@/shared/config/constants';

const POLL_MS = 10_000;

interface Target {
  id: string;
  index: number;
  hasSessions: boolean;
  queue: string;
  perpMarket: string;
}

export function useMarketTradingStatePoller() {
  const { connection } = useConnection();
  const serverConfig = useAtomValue(serverConfigAtom);
  const markets = useAtomValue(marketsAtom);
  const setStates = useSetAtom(marketTradingStatesAtom);

  const programId = serverConfig?.program_id || config.devnet.mangoProgramId;
  const group = serverConfig?.group || config.devnet.mangoGroupPk;

  const targets = useMemo<Target[]>(() => {
    if (!programId || !group) return [];
    const byIndex = new Map(serverConfig?.markets?.map(m => [m.market_index, m]) ?? []);
    const out: Target[] = [];
    for (const market of markets) {
      const index = Number(market.uuid);
      if (!Number.isInteger(index) || index < 0 || index > 0xffff) continue;
      try {
        const listed = byIndex.get(index);
        out.push({
          id: market.uuid,
          index,
          hasSessions: rwaCalendarOf(market) !== null,
          queue:
            listed?.execution_queue?.address ||
            deriveExecutionQueueV5Address(programId, group, index).toBase58(),
          perpMarket:
            listed?.perp_market || derivePerpMarketAddress(programId, group, index).toBase58(),
        });
      } catch {
        // A malformed program or group key: leave this market unknown.
      }
    }
    return out;
  }, [markets, programId, group, serverConfig]);

  const query = useQuery({
    queryKey: ['market-trading-state', programId, group, targets.map(t => t.id).join(',')],
    enabled: targets.length > 0,
    refetchInterval: POLL_MS,
    refetchIntervalInBackground: false,
    retry: 1,
    queryFn: async (): Promise<Record<string, MarketTradingState>> => {
      const keys = targets.flatMap(t => [new PublicKey(t.queue), new PublicKey(t.perpMarket)]);
      const infos = await connection.getMultipleAccountsInfo(keys, 'confirmed');
      const states: Record<string, MarketTradingState> = {};
      targets.forEach((t, i) => {
        const queue = infos[2 * i];
        const perp = infos[2 * i + 1];
        states[t.id] = deriveTradingState({
          pauseIngress: decodeQueuePauseIngress(queue?.data),
          flags: decodePerpMarketFlags(perp?.data, t.index),
          hasSessions: t.hasSessions,
        });
      });
      return states;
    },
  });

  useEffect(() => {
    if (query.data) setStates(query.data);
  }, [query.data, setStates]);
}
