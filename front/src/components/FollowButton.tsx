"use client";

import { useQueryClient } from "@tanstack/react-query";
import { UserCheck, UserPlus } from "lucide-react";
import { useEffect } from "react";
import { zeroAddress } from "viem";
import type { Address } from "viem";
import {
  useAccount,
  useReadContract,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { followsContract } from "@/config/followsContract";
import { socialContract } from "@/config/socialContract";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";

// « Suivre » ou « Abonné » (« Se désabonner » au survol) sur le profil d'un autre compte.
export function FollowButton({ user }: { user: Address }) {
  const { address, chainId } = useAccount();
  const queryClient = useQueryClient();
  const me = useReadContract({
    ...socialContract,
    functionName: "authors",
    args: [address ?? zeroAddress],
    query: { enabled: address !== undefined },
  });
  const following = useReadContract({
    ...followsContract,
    functionName: "isFollowing",
    args: [address ?? zeroAddress, user],
    query: { enabled: address !== undefined },
  });
  const { mutate, data: hash, isPending, error } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });

  // Les compteurs du profil et le bouton sont des lectures wagmi : on les relit toutes, avec le fil Abonnements.
  useEffect(() => {
    if (receipt.isSuccess) {
      queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] === "readContract" });
      queryClient.invalidateQueries({ queryKey: ["following-feed"] });
    }
  }, [receipt.isSuccess, queryClient]);

  const isRegistered = me.data?.[1] ?? false;
  const isFollowing = following.data ?? false;
  const isBusy = isPending || receipt.isLoading;
  const canAct =
    isRegistered && following.isSuccess && chainId === followsContract.chainId && !isBusy;

  function toggle() {
    mutate({
      ...followsContract,
      functionName: isFollowing ? "unfollow" : "follow",
      args: [user],
    });
  }

  const title = isRegistered ? undefined : "Inscris-toi pour suivre des comptes";

  return (
    <div className="flex flex-col items-end gap-1">
      {isFollowing ? (
        <button
          type="button"
          disabled={!canAct}
          onClick={toggle}
          className="btn-secondary group flex items-center gap-2 enabled:hover:border-danger enabled:hover:text-danger"
        >
          <UserCheck className="size-4" aria-hidden />
          <span className="group-enabled:group-hover:hidden">Abonné</span>
          <span className="hidden group-enabled:group-hover:inline">Se désabonner</span>
        </button>
      ) : (
        <button
          type="button"
          disabled={!canAct}
          onClick={toggle}
          title={title}
          className="btn-primary flex items-center gap-2"
        >
          <UserPlus className="size-4" aria-hidden />
          Suivre
        </button>
      )}
      {isBusy ? <span className="text-xs text-muted">Transaction en cours…</span> : null}
      {error ? <p className="text-sm text-danger">{getContractErrorMessage(error)}</p> : null}
    </div>
  );
}
