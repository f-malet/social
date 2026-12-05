import type { Address } from "viem";
import type { FeedItem } from "@/types/FeedItem";
import type { FeedPost } from "@/types/FeedPost";

// Une création de post (reposter null) ou un retweet, repéré par son log dans la chaîne.
export type FeedEntry = {
  id: bigint;
  reposter: Address | null;
  timestamp: bigint;
  blockNumber: bigint;
  logIndex: number;
};

// Le plus récent d'abord, dans l'ordre où la chaîne a enregistré les événements.
export function compareEntries(a: FeedEntry, b: FeedEntry): number {
  if (a.blockNumber !== b.blockNumber) {
    return a.blockNumber < b.blockNumber ? 1 : -1;
  }
  return b.logIndex - a.logIndex;
}

// Position d'une entrée dans la chaîne : la page suivante reprend juste après la dernière affichée.
export type EntryCursor = { blockNumber: bigint; logIndex: number };

export function isOlderThan(entry: FeedEntry, cursor: EntryCursor): boolean {
  return compareEntries(entry, { ...entry, ...cursor }) > 0;
}

export function toFeedItems(
  entries: FeedEntry[],
  postById: Map<bigint, FeedPost>,
  pseudoByReposter: Map<Address, string>,
): FeedItem[] {
  return entries.flatMap((entry): FeedItem[] => {
    const post = postById.get(entry.id);
    // Un post masqué (ou une réponse sous un parent masqué) n'apparaît plus du tout, retweets compris.
    if (!post || post.hidden) {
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
