"use client";

import { isAddressEqual } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { socialContract } from "@/config/socialContract";

// Vrai si le compte connecté est l'owner de Social, le seul qui gère les admins.
export function useIsOwner() {
  const { address } = useAccount();
  const owner = useReadContract({ ...socialContract, functionName: "owner" });
  return {
    isOwner: address !== undefined && owner.data !== undefined && isAddressEqual(address, owner.data),
    isPending: owner.isPending,
  };
}
