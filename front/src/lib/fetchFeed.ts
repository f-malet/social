import type { Address, PublicClient } from "viem";
import { socialDeployBlock, socialContract } from "@/config/socialContract";
import { fetchPostsByIds } from "@/lib/fetchPostsByIds";
import { fetchPseudos } from "@/lib/fetchPseudos";
import type { FeedItem } from "@/types/FeedItem";

export const FEED_SIZE = 10;

type FeedEntry = {
  id: bigint;
  reposter: Address | null;
  timestamp: bigint;
  blockNumber: bigint;
  logIndex: number;
};

function getLatestIds(total: number): bigint[] {
  const ids: bigint[] = [];
  const lowestId = Math.max(0, total - FEED_SIZE);
  for (let id = total - 1; id >= lowestId; id--) {
    ids.push(BigInt(id));
  }
  return ids;
}

// Most recent first, in the order the chain recorded the events.
function compareEntries(a: FeedEntry, b: FeedEntry): number {
  if (a.blockNumber !== b.blockNumber) {
    return a.blockNumber < b.blockNumber ? 1 : -1;
  }
  return b.logIndex - a.logIndex;
}

// The latest posts and reposts mixed together. A repost may point to a post
// older than the latest ones, so the posts are read once the entries are picked.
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
    publicClient.getContractEvents({
      ...socialContract,
      eventName: "PostCreated",
      args: { id: latestIds },
      fromBlock: socialDeployBlock,
    }),
    publicClient.getContractEvents({
      ...socialContract,
      eventName: "PostReposted",
      fromBlock: socialDeployBlock,
    }),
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

  return entries.flatMap((entry): FeedItem[] => {
    const post = postById.get(entry.id);
    if (!post) {
      return [];
    }
    if (!entry.reposter) {
      return [{ kind: "post", post }];
    }
    return [
      {
        kind: "repost",
        post,
        reposter: entry.reposter,
        reposterPseudo: pseudoByReposter.get(entry.reposter) ?? "",
        timestamp: entry.timestamp,
      },
    ];
  });
}
