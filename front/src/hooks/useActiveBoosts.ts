"use client";

import { useQuery } from "@tanstack/react-query";
import type { PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { boostsContract } from "@/config/boostsContract";
import { fetchActiveBoosts } from "@/lib/fetchActiveBoosts";

// Also makes an expired boost disappear within 15 s.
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
