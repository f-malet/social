"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import type { Address, PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { REFRESH_INTERVAL_MS } from "@/config/chain";
import { socialContract } from "@/config/socialContract";
import type { EntryCursor } from "@/lib/feedEntries";
import { fetchFollowingFeedPage } from "@/lib/fetchFollowingFeed";

export function useFollowingFeed(viewer: Address | undefined) {
  const publicClient = usePublicClient({ chainId: socialContract.chainId });

  return useInfiniteQuery({
    queryKey: ["following-feed", viewer],
    enabled: publicClient !== undefined && viewer !== undefined,
    refetchInterval: REFRESH_INTERVAL_MS,
    initialPageParam: null as EntryCursor | null,
    queryFn: ({ pageParam }) => {
      return fetchFollowingFeedPage(publicClient as PublicClient, viewer as Address, pageParam);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}
