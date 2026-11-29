"use client";

import { useReadContracts } from "wagmi";
import { socialTokenContract } from "@/config/socialTokenContract";
import { usdcContract } from "@/config/usdcContract";

// The treasury as SocialToken sees it, read in one multicall: its owner, the USDC it holds,
// the part owed to SOC holders (reserve) and the part the owner may withdraw (surplus).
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
