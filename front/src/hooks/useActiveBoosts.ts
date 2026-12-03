"use client";

import { useQuery } from "@tanstack/react-query";
import type { PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { REFRESH_INTERVAL_MS } from "@/config/chain";
import { boostsContract } from "@/config/boostsContract";
import { fetchActiveBoosts } from "@/lib/fetchActiveBoosts";


export function useActiveBoosts() {
  const publicClient = usePublicClient({ chainId: boostsContract.chainId });

  return useQuery({
    queryKey: ["boosts"],
    enabled: publicClient !== undefined,
    // Fait aussi disparaître une mise en avant expirée en moins d'une minute.
    refetchInterval: REFRESH_INTERVAL_MS,
    queryFn: () => {
      return fetchActiveBoosts(publicClient as PublicClient);
    },
  });
}
