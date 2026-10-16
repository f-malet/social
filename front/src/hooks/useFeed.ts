"use client";

import { useQuery } from "@tanstack/react-query";
import type { PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { tweetchainContract } from "@/config/contract";
import { fetchFeed } from "@/lib/fetchFeed";

const REFRESH_INTERVAL_MS = 15000;

export function useFeed() {
  const publicClient = usePublicClient({ chainId: tweetchainContract.chainId });

  return useQuery({
    queryKey: ["feed"],
    enabled: publicClient !== undefined,
    refetchInterval: REFRESH_INTERVAL_MS,
    queryFn: () => {
      return fetchFeed(publicClient as PublicClient);
    },
  });
}
