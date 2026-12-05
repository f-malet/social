"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import type { PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { REFRESH_INTERVAL_MS } from "@/config/chain";
import { socialContract } from "@/config/socialContract";
import { fetchHashtagPostsPage } from "@/lib/fetchHashtagPosts";

export function useHashtagPosts(name: string) {
  const publicClient = usePublicClient({ chainId: socialContract.chainId });

  return useInfiniteQuery({
    queryKey: ["hashtag-posts", name],
    enabled: publicClient !== undefined,
    refetchInterval: REFRESH_INTERVAL_MS,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => {
      return fetchHashtagPostsPage(publicClient as PublicClient, name, pageParam);
    },
    getNextPageParam: (lastPage) => lastPage.nextOffset,
  });
}
