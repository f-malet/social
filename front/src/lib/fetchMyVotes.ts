import type { Address, PublicClient } from "viem";
import { socialDeployBlock, socialContract } from "@/config/socialContract";
import type { Vote } from "@/types/Vote";

export async function fetchMyVotes(
  publicClient: PublicClient,
  voter: Address,
): Promise<Map<bigint, Vote>> {
  const [likes, dislikes] = await Promise.all([
    publicClient.getContractEvents({
      ...socialContract,
      eventName: "PostLiked",
      args: { voter },
      fromBlock: socialDeployBlock,
    }),
    publicClient.getContractEvents({
      ...socialContract,
      eventName: "PostDisliked",
      args: { voter },
      fromBlock: socialDeployBlock,
    }),
  ]);

  const votes = new Map<bigint, Vote>();
  for (const log of likes) {
    if (log.args.id !== undefined) {
      votes.set(log.args.id, "like");
    }
  }
  for (const log of dislikes) {
    if (log.args.id !== undefined) {
      votes.set(log.args.id, "dislike");
    }
  }
  return votes;
}
