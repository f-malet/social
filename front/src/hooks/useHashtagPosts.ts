"use client";

import { useQuery } from "@tanstack/react-query";
import type { PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { REFRESH_INTERVAL_MS } from "@/config/chain";
import { socialContract } from "@/config/socialContract";
import { fetchHashtagPosts } from "@/lib/fetchHashtagPosts";

export function useHashtagPosts(name: string) {
  const publicClient = usePublicClient({ chainId: socialContract.chainId });

  return useQuery({
    queryKey: ["hashtag-posts", name],
    enabled: publicClient !== undefined,
    refetchInterval: REFRESH_INTERVAL_MS,
    queryFn: () => {
      return fetchHashtagPosts(publicClient as PublicClient, name);
    },
  });
}
