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
import { getLogsInRanges } from "@/lib/getLogsInRanges";
import type { FeedItem } from "@/types/FeedItem";

export type MentionPostsPage = {
  items: FeedItem[];
  nextCursor: EntryCursor | null;
};

// Une page des posts qui mentionnent `user`, le plus récent d'abord ; sans curseur, la première.
// `user` est indexé dans Mentioned. Les posts masqués sont écartés par toFeedItems.
export async function fetchMentionPostsPage(
  publicClient: PublicClient,
  user: Address,
  cursor: EntryCursor | null,
): Promise<MentionPostsPage> {
  const logs = await getLogsInRanges(publicClient, socialDeployBlock, (fromBlock, toBlock) =>
    publicClient.getContractEvents({
      ...socialContract,
      eventName: "Mentioned",
      args: { user },
      fromBlock,
      toBlock,
    }),
  );

  const candidates: FeedEntry[] = logs
    .map((log) => ({
      id: log.args.postId as bigint,
      reposter: null,
      // La date affichée est celle du post, lue avec lui.
      timestamp: 0n,
      blockNumber: log.blockNumber,
      logIndex: log.logIndex,
    }))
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
  return { items: toFeedItems(entries, postById, new Map()), nextCursor };
}
