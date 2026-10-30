import type { Address } from "viem";
import type { FeedItem } from "@/types/FeedItem";
import type { FeedPost } from "@/types/FeedPost";

// A post creation (reposter null) or a repost, located by its log in the chain.
export type FeedEntry = {
  id: bigint;
  reposter: Address | null;
  timestamp: bigint;
  blockNumber: bigint;
  logIndex: number;
};

// Most recent first, in the order the chain recorded the events.
export function compareEntries(a: FeedEntry, b: FeedEntry): number {
  if (a.blockNumber !== b.blockNumber) {
    return a.blockNumber < b.blockNumber ? 1 : -1;
  }
  return b.logIndex - a.logIndex;
}

export function toFeedItems(
  entries: FeedEntry[],
  postById: Map<bigint, FeedPost>,
  pseudoByReposter: Map<Address, string>,
): FeedItem[] {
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
