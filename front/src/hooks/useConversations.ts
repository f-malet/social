"use client";

import { useQuery } from "@tanstack/react-query";
import type { Address, PublicClient } from "viem";
import { useAccount, usePublicClient } from "wagmi";
import { REFRESH_INTERVAL_MS } from "@/config/chain";
import { dmContract } from "@/config/dmContract";
import { useMessagingKeys } from "@/hooks/useMessagingKeys";
import { fetchConversations } from "@/lib/fetchConversations";


export function useConversations() {
  const { address } = useAccount();
  const { keys } = useMessagingKeys();
  const publicClient = usePublicClient({ chainId: dmContract.chainId });

  return useQuery({
    queryKey: ["conversations", address],
    enabled: publicClient !== undefined && address !== undefined && keys !== null,
    refetchInterval: REFRESH_INTERVAL_MS,
    queryFn: () => {
      return fetchConversations(
        publicClient as PublicClient,
        address as Address,
        keys?.privateKey as Uint8Array,
      );
    },
  });
}
