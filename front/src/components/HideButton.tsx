"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { EyeOff } from "lucide-react";
import { isAddressEqual, zeroAddress } from "viem";
import {
  useAccount,
  useReadContract,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { socialContract } from "@/config/socialContract";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import type { FeedPost } from "@/types/FeedPost";

// Masquer un post : réservé à son auteur et aux admins, comme dans le contrat (hidePost).
// Le masquage est définitif, d'où une confirmation avant la transaction.
export function HideButton({ post }: { post: FeedPost }) {
  const { address, chainId } = useAccount();
  const queryClient = useQueryClient();
  const [isConfirming, setIsConfirming] = useState(false);
  const isAdmin = useReadContract({
    ...socialContract,
    functionName: "isAdmin",
    args: [address ?? zeroAddress],
    query: { enabled: address !== undefined },
  });
  const { mutate, data: hash, isPending, error } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (receipt.isSuccess) {
      // Le post masqué, ses réponses et les tweets mis en avant changent partout.
      queryClient.invalidateQueries();
    }
  }, [receipt.isSuccess, queryClient]);

  const isMine = address !== undefined && isAddressEqual(address, post.author);
  if (address === undefined || chainId !== socialContract.chainId || (!isMine && !isAdmin.data)) {
    return null;
  }

  const isBusy = isPending || receipt.isLoading;

  function hide() {
    mutate(
      { ...socialContract, functionName: "hidePost", args: [post.id] },
      { onSettled: () => setIsConfirming(false) },
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        {isBusy ? (
          <span className="self-center text-xs text-muted">Masquage en cours…</span>
        ) : isConfirming ? (
          <>
            <span className="text-sm text-muted">
              {isMine ? "Masquer ton post" : "Masquer ce post (admin)"} ? C&apos;est définitif.
            </span>
            <button
              type="button"
              onClick={hide}
              className="btn-danger"
            >
              Masquer
            </button>
            <button type="button" onClick={() => setIsConfirming(false)} className="btn-secondary px-2 py-1">
              Annuler
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setIsConfirming(true)}
            title={isMine ? "Masquer ton post" : "Masquer ce post (admin)"}
            aria-label="Masquer"
            className="action action-hide"
          >
            <EyeOff className="size-4" aria-hidden />
          </button>
        )}
      </div>
      {error ? <p className="text-sm text-danger">{getContractErrorMessage(error)}</p> : null}
    </div>
  );
}
