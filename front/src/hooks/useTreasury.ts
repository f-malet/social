"use client";

import { useReadContracts } from "wagmi";
import { socialTokenContract } from "@/config/socialTokenContract";
import { usdcContract } from "@/config/usdcContract";

// La trésorerie vue par SocialToken, lue en un seul multicall : son owner, l'USDC qu'il détient,
// la part due aux détenteurs de SOC (réserve) et la part que l'owner peut retirer (excédent).
export function useTreasury() {
  const reads = useReadContracts({
    contracts: [
      { ...socialTokenContract, functionName: "owner" },
      { ...usdcContract, functionName: "balanceOf", args: [socialTokenContract.address] },
      { ...socialTokenContract, functionName: "reserve" },
      { ...socialTokenContract, functionName: "surplus" },
    ],
    allowFailure: false,
  });

  const [owner, held, reserve, surplus] = reads.data ?? [];
  return { owner, held, reserve, surplus, isError: reads.isError, queryKey: reads.queryKey };
}
