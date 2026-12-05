import type { Address, PublicClient } from "viem";
import { socialDeployBlock, socialContract } from "@/config/socialContract";
import {
  compareEntries,
  isOlderThan,
  toFeedItems,
  type EntryCursor,
  type FeedEntry,
} from "@/lib/feedEntries";
import { FEED_SIZE } from "@/lib/fetchFeed";
import { fetchPostsByIds } from "@/lib/fetchPostsByIds";
import type { FeedItem } from "@/types/FeedItem";
import { getLogsInRanges } from "@/lib/getLogsInRanges";

export type AuthorPostsPage = {
  items: FeedItem[];
  nextCursor: EntryCursor | null;
};

// Une page des posts et retweets d'un auteur, le plus récent d'abord ; sans curseur, la première.
// `author` est indexé dans PostCreated et `reposter` dans PostReposted.
export async function fetchAuthorPostsPage(
  publicClient: PublicClient,
  author: Address,
  pseudo: string,
  cursor: EntryCursor | null,
): Promise<AuthorPostsPage> {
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

  const candidates: FeedEntry[] = [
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
    .filter((entry) => cursor === null || isOlderThan(entry, cursor))
    .sort(compareEntries);
  const entries = candidates.slice(0, FEED_SIZE);
  const last = entries.at(-1);
  const nextCursor =
    last && candidates.length > FEED_SIZE
      ? { blockNumber: last.blockNumber, logIndex: last.logIndex }
      : null;

  const postById = await fetchPostsByIds(
    publicClient,
    entries.map((entry) => entry.id),
  );
  return { items: toFeedItems(entries, postById, new Map([[author, pseudo]])), nextCursor };
}
