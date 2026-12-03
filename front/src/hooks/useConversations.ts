"use client";

import { useQuery } from "@tanstack/react-query";
import type { Address, PublicClient } from "viem";
import { useAccount, usePublicClient } from "wagmi";
import { dmContract } from "@/config/dmContract";
import { useMessagingKeys } from "@/hooks/useMessagingKeys";
import { fetchConversations } from "@/lib/fetchConversations";

// Une discussion se suit de plus près que le reste du site (relu toutes les minutes). La requête
// ne tourne que quand la messagerie est activée.
const CONVERSATIONS_REFRESH_INTERVAL_MS = 15_000;

export function useConversations() {
  const { address } = useAccount();
  const { keys } = useMessagingKeys();
  const publicClient = usePublicClient({ chainId: dmContract.chainId });

  return useQuery({
    queryKey: ["conversations", address],
    enabled: publicClient !== undefined && address !== undefined && keys !== null,
    refetchInterval: CONVERSATIONS_REFRESH_INTERVAL_MS,
    queryFn: () => {
      return fetchConversations(
        publicClient as PublicClient,
        address as Address,
        keys?.privateKey as Uint8Array,
      );
    },
  });
}
