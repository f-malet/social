"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { Hash } from "viem";
import { useWaitForTransactionReceipt } from "wagmi";
import { useSocBalances } from "@/hooks/useSocBalances";

// Waits for the transaction, then refreshes the USDC and SOC balances once.
export function useRefreshBalancesAfter(hash: Hash | undefined) {
  const queryClient = useQueryClient();
  const { queryKey } = useSocBalances();
  const receipt = useWaitForTransactionReceipt({ hash });
  // The balances' queryKey is a new array on each render: without this, the effect
  // would refresh the balances again after every refresh.
  const refreshedHash = useRef<Hash | undefined>(undefined);

  useEffect(() => {
    if (receipt.isSuccess && hash !== refreshedHash.current) {
      refreshedHash.current = hash;
      queryClient.invalidateQueries({ queryKey });
    }
  }, [receipt.isSuccess, hash, queryClient, queryKey]);

  return receipt;
}
