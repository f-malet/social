"use client";

import { useQuery } from "@tanstack/react-query";
import type { PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { boostsContract } from "@/config/boostsContract";
import { fetchActiveBoosts } from "@/lib/fetchActiveBoosts";

// Fait aussi disparaître une mise en avant expirée en moins de 15 s.
const REFRESH_INTERVAL_MS = 15000;

export function useActiveBoosts() {
  const publicClient = usePublicClient({ chainId: boostsContract.chainId });

  return useQuery({
    queryKey: ["boosts"],
    enabled: publicClient !== undefined,
    refetchInterval: REFRESH_INTERVAL_MS,
    queryFn: () => {
      return fetchActiveBoosts(publicClient as PublicClient);
    },
  });
}
