import type { Address, PublicClient } from "viem";
import { socialDeployBlock, socialContract } from "@/config/socialContract";
import {
  compareEntries,
  isOlderThan,
  toFeedItems,
  type EntryCursor,
  type FeedEntry,
} from "@/lib/feedEntries";
import { fetchPostsByIds } from "@/lib/fetchPostsByIds";
import { fetchPseudos } from "@/lib/fetchPseudos";
import type { FeedItem } from "@/types/FeedItem";
import { getLogsInRanges } from "@/lib/getLogsInRanges";

export const FEED_SIZE = 10;

const SCAN_BATCH_SIZE = 20;

// Où reprendre pour la page suivante : les posts autonomes d'id inférieur à rootBelow, et les
// retweets plus anciens que la dernière entrée affichée (before).
export type FeedCursor = {
  rootBelow: number;
  before: EntryCursor;
};

export type FeedPage = {
  items: FeedItem[];
  nextCursor: FeedCursor | null;
};

// Jusqu'à FEED_SIZE posts autonomes d'id inférieur à `below`, du plus récent au plus ancien : les
// réponses ne vont pas dans le fil. On lit getPost par paquets. `exhausted` : on est arrivé au post 0.
async function getRootIdsBelow(
  publicClient: PublicClient,
  below: number,
): Promise<{ ids: bigint[]; exhausted: boolean }> {
  const ids: bigint[] = [];
  let next = below - 1;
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
    for (let index = 0; index < batch.length && ids.length < FEED_SIZE; index++) {
      if (!posts[index].isReply) {
        ids.push(batch[index]);
      }
      next = Number(batch[index]) - 1;
    }
  }
  return { ids, exhausted: next < 0 };
}

// Une page du fil : posts autonomes et retweets mélangés, du plus récent au plus ancien. Sans
// curseur, la première page. Un retweet peut pointer vers un post plus ancien que ceux de la page,
// donc les posts sont lus une fois les entrées choisies.
export async function fetchFeedPage(
  publicClient: PublicClient,
  cursor: FeedCursor | null,
): Promise<FeedPage> {
  const rootBelow =
    cursor?.rootBelow ??
    Number(await publicClient.readContract({ ...socialContract, functionName: "getPostsCount" }));

  const roots = await getRootIdsBelow(publicClient, rootBelow);

  const [createdLogs, repostedLogs] = await Promise.all([
    roots.ids.length === 0
      ? Promise.resolve([])
      : getLogsInRanges(publicClient, socialDeployBlock, (fromBlock, toBlock) =>
          publicClient.getContractEvents({
            ...socialContract,
            eventName: "PostCreated",
            args: { id: roots.ids },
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

  const reposts: FeedEntry[] = repostedLogs.map((log) => ({
    id: log.args.id as bigint,
    reposter: log.args.reposter as Address,
    timestamp: log.args.timestamp ?? 0n,
    blockNumber: log.blockNumber,
    logIndex: log.logIndex,
  }));
  const candidates: FeedEntry[] = [
    ...createdLogs.map((log) => ({
      id: log.args.id as bigint,
      reposter: null,
      timestamp: log.args.timestamp ?? 0n,
      blockNumber: log.blockNumber,
      logIndex: log.logIndex,
    })),
    ...(cursor ? reposts.filter((entry) => isOlderThan(entry, cursor.before)) : reposts),
  ].sort(compareEntries);
  const entries = candidates.slice(0, FEED_SIZE);

  const last = entries.at(-1);
  const hasMore = candidates.length > FEED_SIZE || !roots.exhausted;
  // Les posts autonomes lus mais pas retenus sont plus anciens que la dernière entrée : la page
  // suivante repart sous le plus petit id retenu.
  const includedRootIds = entries.flatMap((entry) => (entry.reposter ? [] : [Number(entry.id)]));
  const nextCursor =
    last && hasMore
      ? {
          rootBelow: includedRootIds.length > 0 ? Math.min(...includedRootIds) : rootBelow,
          before: { blockNumber: last.blockNumber, logIndex: last.logIndex },
        }
      : null;

  const reposters = entries.flatMap((entry) => (entry.reposter ? [entry.reposter] : []));
  const [postById, pseudoByReposter] = await Promise.all([
    fetchPostsByIds(
      publicClient,
      entries.map((entry) => entry.id),
    ),
    fetchPseudos(publicClient, reposters),
  ]);

  return { items: toFeedItems(entries, postById, pseudoByReposter), nextCursor };
}
