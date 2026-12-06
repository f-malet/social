"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import type { Address, PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { REFRESH_INTERVAL_MS } from "@/config/chain";
import { socialContract } from "@/config/socialContract";
import type { EntryCursor } from "@/lib/feedEntries";
import { fetchMentionPostsPage } from "@/lib/fetchMentionPosts";

export function useMentionPosts(user: Address) {
  const publicClient = usePublicClient({ chainId: socialContract.chainId });

  return useInfiniteQuery({
    queryKey: ["mention-posts", user],
    enabled: publicClient !== undefined,
    refetchInterval: REFRESH_INTERVAL_MS,
    initialPageParam: null as EntryCursor | null,
    queryFn: ({ pageParam }) => {
      return fetchMentionPostsPage(publicClient as PublicClient, user, pageParam);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}
