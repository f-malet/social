"use client";

import { zeroAddress } from "viem";
import { useAccount, useReadContracts } from "wagmi";
import { socialTokenContract } from "@/config/socialTokenContract";
import { usdcContract } from "@/config/usdcContract";

// Soldes USDC et SOC du compte connecté, lus en un seul multicall.
// Partagés via le cache de React Query : le header et la page Portefeuille affichent les mêmes valeurs.
export function useSocBalances() {
  const { address } = useAccount();
  const balances = useReadContracts({
    contracts: [
      { ...usdcContract, functionName: "balanceOf", args: [address ?? zeroAddress] },
      { ...socialTokenContract, functionName: "balanceOf", args: [address ?? zeroAddress] },
    ],
    allowFailure: false,
    query: { enabled: address !== undefined },
  });

  return {
    usdc: balances.data?.[0],
    soc: balances.data?.[1],
    isError: balances.isError,
    queryKey: balances.queryKey,
  };
}
