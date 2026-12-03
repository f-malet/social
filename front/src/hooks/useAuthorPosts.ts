"use client";

import { useQuery } from "@tanstack/react-query";
import type { Address, PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { REFRESH_INTERVAL_MS } from "@/config/chain";
import { socialContract } from "@/config/socialContract";
import { fetchAuthorPosts } from "@/lib/fetchAuthorPosts";


export function useAuthorPosts(author: Address | null, pseudo: string) {
  const publicClient = usePublicClient({ chainId: socialContract.chainId });

  return useQuery({
    queryKey: ["author-posts", author],
    enabled: publicClient !== undefined && author !== null,
    refetchInterval: REFRESH_INTERVAL_MS,
    queryFn: () => {
      return fetchAuthorPosts(publicClient as PublicClient, author as Address, pseudo);
    },
  });
}
