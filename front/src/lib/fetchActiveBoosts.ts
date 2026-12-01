import type { PublicClient } from "viem";
import { boostsContract } from "@/config/boostsContract";
import { fetchPostsByIds } from "@/lib/fetchPostsByIds";
import type { FeedPost } from "@/types/FeedPost";

// Nombre de tweets affichés en tête du fil.
const MAX_BOOSTED_POSTS = 3n;

export type BoostedPost = { post: FeedPost; until: bigint };

// Les tweets actuellement en avant, le plus récemment mis en avant d'abord (l'ordre du contrat).
// Un tweet masqué après sa mise en avant est encore listé par le contrat : il est écarté ici.
export async function fetchActiveBoosts(publicClient: PublicClient): Promise<BoostedPost[]> {
  const boosts = await publicClient.readContract({
    ...boostsContract,
    functionName: "getActiveBoosts",
    args: [MAX_BOOSTED_POSTS],
  });
  const posts = await fetchPostsByIds(
    publicClient,
    boosts.map((boost) => boost.postId),
  );

  return boosts.flatMap((boost) => {
    const post = posts.get(boost.postId);
    return post && !post.hidden ? [{ post, until: boost.until }] : [];
  });
}
