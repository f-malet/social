"use client";

import { useQuery } from "@tanstack/react-query";
import type { Address, PublicClient } from "viem";
import { useAccount, usePublicClient } from "wagmi";
import { tweetchainContract } from "@/config/contract";
import { fetchMyVotes } from "@/lib/fetchMyVotes";

export function useMyVotes() {
  const { address } = useAccount();
  const publicClient = usePublicClient({ chainId: tweetchainContract.chainId });

  return useQuery({
    queryKey: ["my-votes", address],
    enabled: publicClient !== undefined && address !== undefined,
    queryFn: () => {
      return fetchMyVotes(publicClient as PublicClient, address as Address);
    },
  });
}
