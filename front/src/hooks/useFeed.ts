"use client";

import { useQuery } from "@tanstack/react-query";
import type { PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { REFRESH_INTERVAL_MS } from "@/config/chain";
import { socialContract } from "@/config/socialContract";
import { fetchFeed } from "@/lib/fetchFeed";


export function useFeed() {
  const publicClient = usePublicClient({ chainId: socialContract.chainId });

  return useQuery({
    queryKey: ["feed"],
    enabled: publicClient !== undefined,
    refetchInterval: REFRESH_INTERVAL_MS,
    queryFn: () => {
      return fetchFeed(publicClient as PublicClient);
    },
  });
}
