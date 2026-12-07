"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { zeroAddress } from "viem";
import {
  useAccount,
  useReadContract,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { socialContract } from "@/config/socialContract";
import { useMyVotes } from "@/hooks/useMyVotes";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import type { FeedPost } from "@/types/FeedPost";
import type { Vote } from "@/types/Vote";

export function VoteButtons({ post }: { post: FeedPost }) {
  const { address, chainId } = useAccount();
  const queryClient = useQueryClient();
  const myVotes = useMyVotes();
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
      queryClient.invalidateQueries({ queryKey: ["following-feed"] });
      queryClient.invalidateQueries({ queryKey: ["mention-posts"] });
      queryClient.invalidateQueries({ queryKey: ["hashtag-posts"] });
      queryClient.invalidateQueries({ queryKey: ["post-thread"] });
      queryClient.invalidateQueries({ queryKey: ["my-votes"] });
    }
  }, [receipt.isSuccess, queryClient]);

  const myVote = myVotes.data?.get(post.id);
  const isRegistered = author.data?.[1] ?? false;
  const isBusy = isPending || receipt.isLoading;
  const canVote =
    isRegistered &&
    chainId === socialContract.chainId &&
    myVotes.isSuccess &&
    myVote === undefined &&
    !isBusy;

  function vote(choice: Vote) {
    mutate({
      ...socialContract,
      functionName: choice === "like" ? "likePost" : "dislikePost",
      args: [post.id],
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1 text-sm text-muted">
        <button
          type="button"
          disabled={!canVote}
          onClick={() => vote("like")}
          aria-pressed={myVote === "like"}
          title="J'aime"
          className="action action-like"
        >
          <ThumbsUp className="size-4" aria-hidden fill={myVote === "like" ? "currentColor" : "none"} />
          {post.nbLikes.toString()}
        </button>
        <button
          type="button"
          disabled={!canVote}
          onClick={() => vote("dislike")}
          aria-pressed={myVote === "dislike"}
          title="Je n'aime pas"
          className="action action-dislike"
        >
          <ThumbsDown className="size-4" aria-hidden fill={myVote === "dislike" ? "currentColor" : "none"} />
          {post.nbDislikes.toString()}
        </button>
        {isBusy ? <span className="self-center text-xs">Vote en cours…</span> : null}
      </div>
      {error ? (
        <p className="text-sm text-danger">{getContractErrorMessage(error)}</p>
      ) : null}
    </div>
  );
}
