import { useQuery } from '@tanstack/react-query';
import { useSetAtom } from 'jotai';
import { useEffect } from 'react';
import axios from 'axios';
import { config } from '@/shared/config/constants';
import { takeBootData } from '@/shared/lib/boot-data';
import { serverConfigAtom, type ServerConfig } from './model';

export const SERVER_CONFIG_QUERY_KEY = ['server-config'] as const;

async function fetchServerConfig(): Promise<ServerConfig> {
  // index.html already asked for it while the bundle was downloading.
  const early = await takeBootData<ServerConfig>('config');
  if (early) return early;
  const res = await axios.get<ServerConfig>(`${config.devnet.gatewayUrl}/config`);
  return res.data;
}

export function useServerConfig() {
  const setServerConfig = useSetAtom(serverConfigAtom);

  const query = useQuery<ServerConfig>({
    queryKey: SERVER_CONFIG_QUERY_KEY,
    queryFn: fetchServerConfig,
    staleTime: 60 * 1000,
    // Markets get listed while pages are open; the group reload in
    // mango-client keys off this list, so keep it fresh.
    refetchInterval: 60 * 1000,
    refetchOnWindowFocus: true,
    retry: 3,
  });

  useEffect(() => {
    if (query.data) {
      setServerConfig(query.data);
    }
  }, [query.data, setServerConfig]);

  return query;
}
