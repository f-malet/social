import type { Address, PublicClient } from "viem";
import { socialDeployBlock, socialContract } from "@/config/socialContract";
import { compareEntries, toFeedItems, type FeedEntry } from "@/lib/feedEntries";
import { FEED_SIZE } from "@/lib/fetchFeed";
import { fetchPostsByIds } from "@/lib/fetchPostsByIds";
import type { FeedItem } from "@/types/FeedItem";
import { getLogsInRanges } from "@/lib/getLogsInRanges";

// Les derniers posts et retweets d'un auteur, le plus récent d'abord.
// `author` est indexé dans PostCreated et `reposter` dans PostReposted.
export async function fetchAuthorPosts(
  publicClient: PublicClient,
  author: Address,
  pseudo: string,
): Promise<FeedItem[]> {
  const [createdLogs, repostedLogs] = await Promise.all([
    getLogsInRanges(publicClient, socialDeployBlock, (fromBlock, toBlock) =>
      publicClient.getContractEvents({
        ...socialContract,
        eventName: "PostCreated",
        args: { author },
        fromBlock,
        toBlock,
      }),
    ),
    getLogsInRanges(publicClient, socialDeployBlock, (fromBlock, toBlock) =>
      publicClient.getContractEvents({
        ...socialContract,
        eventName: "PostReposted",
        args: { reposter: author },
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
      reposter: author,
      timestamp: log.args.timestamp ?? 0n,
      blockNumber: log.blockNumber,
      logIndex: log.logIndex,
    })),
  ]
    .sort(compareEntries)
    .slice(0, FEED_SIZE);

  const postById = await fetchPostsByIds(
    publicClient,
    entries.map((entry) => entry.id),
  );
  return toFeedItems(entries, postById, new Map([[author, pseudo]]));
}
