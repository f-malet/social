"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { isAddressEqual, zeroAddress } from "viem";
import {
  useAccount,
  useReadContract,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { socialContract } from "@/config/socialContract";
import { useMyReposts } from "@/hooks/useMyReposts";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import type { FeedPost } from "@/types/FeedPost";

const BUTTON_CLASSES =
  "flex items-center gap-1 rounded-lg border px-2 py-1 disabled:cursor-not-allowed";
const IDLE_CLASSES =
  "border-line enabled:hover:bg-surface-hover";
const SELECTED_CLASSES =
  "border-accent font-semibold text-fg";

// Les retweets sont définitifs, comme les votes : une fois retweeté, le bouton reste sélectionné.
export function RepostButton({ post }: { post: FeedPost }) {
  const { address, chainId } = useAccount();
  const queryClient = useQueryClient();
  const myReposts = useMyReposts();
  const author = useReadContract({
    ...socialContract,
    functionName: "authors",
    args: [address ?? zeroAddress],
    query: { enabled: address !== undefined },
  });
  const { mutate, data: hash, isPending, error } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (receipt.isSuccess) {
      queryClient.invalidateQueries({ queryKey: ["feed"] });
      queryClient.invalidateQueries({ queryKey: ["author-posts"] });
      queryClient.invalidateQueries({ queryKey: ["mention-posts"] });
      queryClient.invalidateQueries({ queryKey: ["hashtag-posts"] });
      queryClient.invalidateQueries({ queryKey: ["post-thread"] });
      queryClient.invalidateQueries({ queryKey: ["my-reposts"] });
    }
  }, [receipt.isSuccess, queryClient]);

  const isMine = address !== undefined && isAddressEqual(address, post.author);
  const isReposted = myReposts.data?.has(post.id) ?? false;
  const isRegistered = author.data?.[1] ?? false;
  const isBusy = isPending || receipt.isLoading;
  const canRepost =
    isRegistered &&
    !isMine &&
    chainId === socialContract.chainId &&
    myReposts.isSuccess &&
    !isReposted &&
    !isBusy;

  function repost() {
    mutate({
      ...socialContract,
      functionName: "repostPost",
      args: [post.id],
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2 text-sm text-muted">
        <button
          type="button"
          disabled={!canRepost}
          onClick={repost}
          aria-pressed={isReposted}
          title={isMine ? "Tu ne peux pas retweeter ton propre post" : "Retweeter"}
          className={`${BUTTON_CLASSES} ${isReposted ? SELECTED_CLASSES : IDLE_CLASSES}`}
        >
          🔁 {post.nbReposts.toString()}
        </button>
        {isBusy ? <span className="self-center text-xs">Retweet en cours…</span> : null}
      </div>
      {error ? (
        <p className="text-sm text-danger">{getContractErrorMessage(error)}</p>
      ) : null}
    </div>
  );
}
