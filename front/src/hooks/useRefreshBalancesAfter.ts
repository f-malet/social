"use client";

import { useQueryClient } from "@tanstack/react-query";
import type { QueryKey } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { Hash } from "viem";
import { useWaitForTransactionReceipt } from "wagmi";
import { useSocBalances } from "@/hooks/useSocBalances";

// Attend la transaction, puis rafraîchit une fois les soldes USDC et SOC,
// ainsi que les autres lectures que la transaction a modifiées (otherQueryKeys).
export function useRefreshBalancesAfter(hash: Hash | undefined, otherQueryKeys: QueryKey[] = []) {
  const queryClient = useQueryClient();
  const { queryKey } = useSocBalances();
  const receipt = useWaitForTransactionReceipt({ hash });
  // Le queryKey des soldes est un nouveau tableau à chaque rendu : sans ceci, l'effet
  // rafraîchirait de nouveau les soldes après chaque rafraîchissement.
  const refreshedHash = useRef<Hash | undefined>(undefined);

  useEffect(() => {
    if (receipt.isSuccess && hash !== refreshedHash.current) {
      refreshedHash.current = hash;
      queryClient.invalidateQueries({ queryKey });
      for (const otherQueryKey of otherQueryKeys) {
        queryClient.invalidateQueries({ queryKey: otherQueryKey });
      }
    }
  }, [receipt.isSuccess, hash, queryClient, queryKey, otherQueryKeys]);

  return receipt;
}
