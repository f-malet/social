import type { Address, PublicClient } from "viem";
import { socialDeployBlock, socialContract } from "@/config/socialContract";
import { compareEntries, toFeedItems, type FeedEntry } from "@/lib/feedEntries";
import { fetchPostsByIds } from "@/lib/fetchPostsByIds";
import { fetchPseudos } from "@/lib/fetchPseudos";
import type { FeedItem } from "@/types/FeedItem";
import { getLogsInRanges } from "@/lib/getLogsInRanges";

export const FEED_SIZE = 10;

function getLatestIds(total: number): bigint[] {
  const ids: bigint[] = [];
  const lowestId = Math.max(0, total - FEED_SIZE);
  for (let id = total - 1; id >= lowestId; id--) {
    ids.push(BigInt(id));
  }
  return ids;
}

// Les derniers posts et retweets mélangés. Un retweet peut pointer vers un post
// plus ancien que les derniers, donc les posts sont lus une fois les entrées choisies.
export async function fetchFeed(publicClient: PublicClient): Promise<FeedItem[]> {
  const total = await publicClient.readContract({
    ...socialContract,
    functionName: "getPostsCount",
  });

  const latestIds = getLatestIds(Number(total));
  if (latestIds.length === 0) {
    return [];
  }

  const [createdLogs, repostedLogs] = await Promise.all([
    getLogsInRanges(publicClient, socialDeployBlock, (fromBlock, toBlock) =>
      publicClient.getContractEvents({
        ...socialContract,
        eventName: "PostCreated",
        args: { id: latestIds },
        fromBlock,
        toBlock,
      }),
    ),
    getLogsInRanges(publicClient, socialDeployBlock, (fromBlock, toBlock) =>
      publicClient.getContractEvents({
        ...socialContract,
        eventName: "PostReposted",
        fromBlock,
        toBlock,
      }),
    ),
  ]);

  const entries: FeedEntry[] = [
    ...createdLogs.map((log) => ({
      id: log.args.id as bigint,
      reposter: null,
      timestamp: log.args.timestamp ?? 0n,
      blockNumber: log.blockNumber,
      logIndex: log.logIndex,
    })),
    ...repostedLogs.map((log) => ({
      id: log.args.id as bigint,
      reposter: log.args.reposter as Address,
      timestamp: log.args.timestamp ?? 0n,
      blockNumber: log.blockNumber,
      logIndex: log.logIndex,
    })),
  ]
    .sort(compareEntries)
    .slice(0, FEED_SIZE);

  const reposters = entries.flatMap((entry) => (entry.reposter ? [entry.reposter] : []));
  const [postById, pseudoByReposter] = await Promise.all([
    fetchPostsByIds(
      publicClient,
      entries.map((entry) => entry.id),
    ),
    fetchPseudos(publicClient, reposters),
  ]);

  return toFeedItems(entries, postById, pseudoByReposter);
}
