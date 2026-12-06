"use client";

import { useReadContracts } from "wagmi";
import { boostsContract } from "@/config/boostsContract";

// Prix (en unités de SOC) et durée (en secondes) d'une mise en avant, réglables par l'owner de Boosts.
export function useBoostSettings() {
  const result = useReadContracts({
    contracts: [
      { ...boostsContract, functionName: "boostPrice" },
      { ...boostsContract, functionName: "boostDuration" },
    ],
    allowFailure: false,
  });
  const [price, duration] = result.data ?? [undefined, undefined];
  return { price, duration, error: result.error, isPending: result.isPending };
}
