"use client";

import { useQuery } from "@tanstack/react-query";
import type { Address, PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { REFRESH_INTERVAL_MS } from "@/config/chain";
import { donationsContract } from "@/config/donationsContract";
import { fetchDonationHistory } from "@/lib/fetchDonationHistory";

// Clé sous "donations" : un don recharge ce préfixe, donc le profil du donateur et celui du destinataire.
export function useDonationHistory(profile: Address) {
  const publicClient = usePublicClient({ chainId: donationsContract.chainId });

  return useQuery({
    queryKey: ["donations", profile],
    enabled: publicClient !== undefined,
    refetchInterval: REFRESH_INTERVAL_MS,
    queryFn: () => {
      return fetchDonationHistory(publicClient as PublicClient, profile);
    },
  });
}
