"use client";

import { useQuery } from "@tanstack/react-query";
import type { Address, PublicClient } from "viem";
import { useAccount, usePublicClient } from "wagmi";
import { socialContract } from "@/config/socialContract";
import { fetchMyReposts } from "@/lib/fetchMyReposts";

export function useMyReposts() {
  const { address } = useAccount();
  const publicClient = usePublicClient({ chainId: socialContract.chainId });

  return useQuery({
    queryKey: ["my-reposts", address],
    enabled: publicClient !== undefined && address !== undefined,
    queryFn: () => {
      return fetchMyReposts(publicClient as PublicClient, address as Address);
    },
  });
}
