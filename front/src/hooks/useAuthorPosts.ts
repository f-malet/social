"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import type { Address, PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { REFRESH_INTERVAL_MS } from "@/config/chain";
import { socialContract } from "@/config/socialContract";
import { fetchAuthorPostsPage } from "@/lib/fetchAuthorPosts";
import type { EntryCursor } from "@/lib/feedEntries";

export function useAuthorPosts(author: Address | null, pseudo: string) {
  const publicClient = usePublicClient({ chainId: socialContract.chainId });

  return useInfiniteQuery({
    queryKey: ["author-posts", author],
    enabled: publicClient !== undefined && author !== null,
    refetchInterval: REFRESH_INTERVAL_MS,
    initialPageParam: null as EntryCursor | null,
    queryFn: ({ pageParam }) => {
      return fetchAuthorPostsPage(publicClient as PublicClient, author as Address, pseudo, pageParam);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}
