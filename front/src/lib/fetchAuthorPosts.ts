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
import { fetchPseudos } from "@/lib/fetchPseudos";
import type { FeedItem } from "@/types/FeedItem";
import { getLogsInRanges } from "@/lib/getLogsInRanges";

export type AuthorPostsPage = {
  items: FeedItem[];
  nextCursor: EntryCursor | null;
};

// Une page des posts et retweets d'un auteur, le plus récent d'abord ; sans curseur, la première.
export async function fetchAuthorPostsPage(
  publicClient: PublicClient,
  author: Address,
  pseudo: string,
  cursor: EntryCursor | null,
): Promise<AuthorPostsPage> {
  return fetchAccountsPostsPage(publicClient, [author], cursor, new Map([[author, pseudo]]));
}

// Une page des posts et retweets de plusieurs comptes à la fois (le fil Abonnements), le plus
// récent d'abord. `author` est indexé dans PostCreated et `reposter` dans PostReposted : une liste
// d'adresses y est un « ou », lu en une seule requête par tranche de blocs. Sans `knownPseudos`, on
// lit le pseudo des seuls auteurs de retweets de la page.
export async function fetchAccountsPostsPage(
  publicClient: PublicClient,
  accounts: Address[],
  cursor: EntryCursor | null,
  knownPseudos?: Map<Address, string>,
): Promise<AuthorPostsPage> {
  const [createdLogs, repostedLogs] = await Promise.all([
    getLogsInRanges(publicClient, socialDeployBlock, (fromBlock, toBlock) =>
      publicClient.getContractEvents({
        ...socialContract,
        eventName: "PostCreated",
        args: { author: accounts },
        fromBlock,
        toBlock,
      }),
    ),
    getLogsInRanges(publicClient, socialDeployBlock, (fromBlock, toBlock) =>
      publicClient.getContractEvents({
        ...socialContract,
        eventName: "PostReposted",
        args: { reposter: accounts },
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
      reposter: log.args.reposter as Address,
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

  const reposters = entries.flatMap((entry) => (entry.reposter ? [entry.reposter] : []));
  const [postById, pseudoByReposter] = await Promise.all([
    fetchPostsByIds(
      publicClient,
      entries.map((entry) => entry.id),
    ),
    knownPseudos ?? fetchPseudos(publicClient, reposters),
  ]);
  return { items: toFeedItems(entries, postById, pseudoByReposter), nextCursor };
}
