import type { Address, PublicClient } from "viem";
import { deployBlock, tweetchainContract } from "@/config/contract";
import type { Vote } from "@/types/Vote";

export async function fetchMyVotes(
  publicClient: PublicClient,
  voter: Address,
): Promise<Map<bigint, Vote>> {
  const [likes, dislikes] = await Promise.all([
    publicClient.getContractEvents({
      ...tweetchainContract,
      eventName: "PostLiked",
      args: { voter },
      fromBlock: deployBlock,
    }),
    publicClient.getContractEvents({
      ...tweetchainContract,
      eventName: "PostDisliked",
      args: { voter },
      fromBlock: deployBlock,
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
