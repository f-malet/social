"use client";

import { useQuery } from "@tanstack/react-query";
import type { Address, PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { socialContract } from "@/config/socialContract";
import { loadAvatarCid } from "@/lib/avatarBatcher";

// Clé partagée avec AvatarEditor, qui la rafraîchit après un changement de photo.
export function avatarQueryKey(address: Address) {
  return ["avatar", address.toLowerCase()];
}

// Le CID IPFS de la photo d'un compte ("" sans photo). Une photo change rarement : 5 minutes de cache.
export function useAvatarCid(address: Address) {
  const publicClient = usePublicClient({ chainId: socialContract.chainId });

  return useQuery({
    queryKey: avatarQueryKey(address),
    enabled: publicClient !== undefined,
    staleTime: 5 * 60 * 1000,
    queryFn: () => loadAvatarCid(publicClient as PublicClient, address),
  });
}
