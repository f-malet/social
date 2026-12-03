import type { PublicClient } from "viem";
import { socialContract } from "@/config/socialContract";

export const TRENDS_WINDOW_DAYS = 7;
export const TRENDS_SIZE = 5;
const HASHTAGS_PAGE_SIZE = 100n;

export type TrendingHashtag = {
  name: string;
  count: bigint;
};

// Les hashtags les plus utilisés sur les TRENDS_WINDOW_DAYS derniers jours, lus dans le contrat :
// la liste des hashtags (getHashtags), puis le nombre de posts récents de chacun
// (countHashtagPostsSince). L'heure de référence est celle du dernier bloc, comme dans le contrat.
export async function fetchTrendingHashtags(publicClient: PublicClient): Promise<TrendingHashtag[]> {
  const [latestBlock, total] = await Promise.all([
    publicClient.getBlock(),
    publicClient.readContract({ ...socialContract, functionName: "getHashtagsCount" }),
  ]);
  const since = latestBlock.timestamp - BigInt(TRENDS_WINDOW_DAYS * 24 * 60 * 60);

  const pages = await Promise.all(
    Array.from({ length: Number((total + HASHTAGS_PAGE_SIZE - 1n) / HASHTAGS_PAGE_SIZE) }, (_, page) =>
      publicClient.readContract({
        ...socialContract,
        functionName: "getHashtags",
        args: [BigInt(page) * HASHTAGS_PAGE_SIZE, HASHTAGS_PAGE_SIZE],
      }),
    ),
  );
  const names = pages.flat();

  const counts = await Promise.all(
    names.map((name) =>
      publicClient.readContract({
        ...socialContract,
        functionName: "countHashtagPostsSince",
        args: [name, since],
      }),
    ),
  );

  // Plus de posts d'abord ; à égalité, le hashtag créé le plus récemment (plus loin dans la liste).
  return names
    .map((name, index) => ({ name, count: counts[index], index }))
    .filter((hashtag) => hashtag.count > 0n)
    .sort((a, b) => (a.count === b.count ? b.index - a.index : a.count > b.count ? -1 : 1))
    .slice(0, TRENDS_SIZE)
    .map(({ name, count }) => ({ name, count }));
}
