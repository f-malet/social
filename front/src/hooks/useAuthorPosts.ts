"use client";

import { useQuery } from "@tanstack/react-query";
import type { Address, PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { tweetchainContract } from "@/config/contract";
import { fetchAuthorPosts } from "@/lib/fetchAuthorPosts";

const REFRESH_INTERVAL_MS = 15000;

export function useAuthorPosts(author: Address | null, pseudo: string) {
  const publicClient = usePublicClient({ chainId: tweetchainContract.chainId });

  return useQuery({
    queryKey: ["author-posts", author],
    enabled: publicClient !== undefined && author !== null,
    refetchInterval: REFRESH_INTERVAL_MS,
    queryFn: () => {
      return fetchAuthorPosts(publicClient as PublicClient, author as Address, pseudo);
    },
  });
}
