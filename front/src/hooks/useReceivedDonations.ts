"use client";

import { useQuery } from "@tanstack/react-query";
import type { Address, PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { REFRESH_INTERVAL_MS } from "@/config/chain";
import { donationsContract } from "@/config/donationsContract";
import { fetchReceivedDonations } from "@/lib/fetchReceivedDonations";


export function useReceivedDonations(recipient: Address) {
  const publicClient = usePublicClient({ chainId: donationsContract.chainId });

  return useQuery({
    queryKey: ["donations-received", recipient],
    enabled: publicClient !== undefined,
    refetchInterval: REFRESH_INTERVAL_MS,
    queryFn: () => {
      return fetchReceivedDonations(publicClient as PublicClient, recipient);
    },
  });
}
