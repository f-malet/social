"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import type { PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { REFRESH_INTERVAL_MS } from "@/config/chain";
import { socialContract } from "@/config/socialContract";
import { fetchFeedPage, type FeedCursor } from "@/lib/fetchFeed";

// Le fil page par page (« Voir plus »). Au rafraîchissement, TanStack relit les pages déjà
// chargées dans l'ordre, chaque curseur venant de la page relue juste avant.
export function useFeed() {
  const publicClient = usePublicClient({ chainId: socialContract.chainId });

  return useInfiniteQuery({
    queryKey: ["feed"],
    enabled: publicClient !== undefined,
    refetchInterval: REFRESH_INTERVAL_MS,
    initialPageParam: null as FeedCursor | null,
    queryFn: ({ pageParam }) => {
      return fetchFeedPage(publicClient as PublicClient, pageParam);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}
