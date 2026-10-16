"use client";

import { zeroAddress } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { dmContract } from "@/config/dmContract";

export function useMyPubKey() {
  const { address } = useAccount();

  return useReadContract({
    ...dmContract,
    functionName: "pubKeys",
    args: [address ?? zeroAddress],
    query: { enabled: address !== undefined },
  });
}
