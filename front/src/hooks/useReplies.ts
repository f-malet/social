"use client";

import { useQuery } from "@tanstack/react-query";
import type { PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { REFRESH_INTERVAL_MS } from "@/config/chain";
import { socialContract } from "@/config/socialContract";
import { fetchReplies } from "@/lib/fetchReplies";

// Clé sous "post-thread" : les votes et retweets rechargent déjà ce préfixe.
export function useReplies(id: bigint) {
  const publicClient = usePublicClient({ chainId: socialContract.chainId });

  return useQuery({
    queryKey: ["post-thread", id.toString(), "replies"],
    enabled: publicClient !== undefined,
    refetchInterval: REFRESH_INTERVAL_MS,
    queryFn: () => {
      return fetchReplies(publicClient as PublicClient, id);
    },
  });
}
