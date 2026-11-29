"use client";

import { zeroAddress } from "viem";
import { useAccount, useReadContracts } from "wagmi";
import { socialTokenContract } from "@/config/socialTokenContract";
import { usdcContract } from "@/config/usdcContract";

// USDC and SOC balances of the connected account, read in one multicall.
// Shared through the React Query cache: the header and the wallet page show the same values.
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
