import type { Address, PublicClient } from "viem";
import { socialDeployBlock, socialContract } from "@/config/socialContract";
import { compareEntries, toFeedItems, type FeedEntry } from "@/lib/feedEntries";
import { fetchPostsByIds } from "@/lib/fetchPostsByIds";
import { fetchPseudos } from "@/lib/fetchPseudos";
import type { FeedItem } from "@/types/FeedItem";
import { getLogsInRanges } from "@/lib/getLogsInRanges";

export const FEED_SIZE = 10;

const SCAN_BATCH_SIZE = 20;

// Les FEED_SIZE derniers posts autonomes : les réponses ne vont pas dans le fil. On lit getPost
// par paquets en partant du plus récent, jusqu'à en avoir assez ou arriver au premier post.
async function getLatestRootIds(publicClient: PublicClient, total: number): Promise<bigint[]> {
  const ids: bigint[] = [];
  let next = total - 1;
  while (next >= 0 && ids.length < FEED_SIZE) {
    const batch: bigint[] = [];
    for (let id = next; id >= 0 && id > next - SCAN_BATCH_SIZE; id--) {
      batch.push(BigInt(id));
    }
    const posts = await Promise.all(
      batch.map((id) =>
        publicClient.readContract({ ...socialContract, functionName: "getPost", args: [id] }),
      ),
    );
    batch.forEach((id, index) => {
      if (!posts[index].isReply && ids.length < FEED_SIZE) {
        ids.push(id);
      }
    });
    next -= SCAN_BATCH_SIZE;
  }
  return ids;
}

// Les derniers posts autonomes et les retweets mélangés. Un retweet peut pointer vers un post
// plus ancien que les derniers, donc les posts sont lus une fois les entrées choisies.
export async function fetchFeed(publicClient: PublicClient): Promise<FeedItem[]> {
  const total = await publicClient.readContract({
    ...socialContract,
    functionName: "getPostsCount",
  });

  const latestIds = await getLatestRootIds(publicClient, Number(total));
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
