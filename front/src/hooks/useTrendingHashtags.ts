"use client";

import { useQuery } from "@tanstack/react-query";
import type { PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { REFRESH_INTERVAL_MS } from "@/config/chain";
import { socialContract } from "@/config/socialContract";
import { fetchTrendingHashtags } from "@/lib/fetchTrendingHashtags";

export function useTrendingHashtags() {
  const publicClient = usePublicClient({ chainId: socialContract.chainId });

  return useQuery({
    queryKey: ["trending-hashtags"],
    enabled: publicClient !== undefined,
    refetchInterval: REFRESH_INTERVAL_MS,
    queryFn: () => {
      return fetchTrendingHashtags(publicClient as PublicClient);
    },
  });
}
