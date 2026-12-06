import type { PublicClient } from "viem";
import { boostsContract } from "@/config/boostsContract";
import { fetchPostsByIds } from "@/lib/fetchPostsByIds";
import type { FeedPost } from "@/types/FeedPost";

export type BoostedPost = { post: FeedPost; until: bigint };

// Les tweets actuellement en avant (3 au plus), celui qui finit le plus tard d'abord (l'ordre du contrat).
// Le contrat écarte déjà les tweets masqués ; le filtre ci-dessous couvre un masquage entre les deux lectures.
export async function fetchActiveBoosts(publicClient: PublicClient): Promise<BoostedPost[]> {
  const boosts = await publicClient.readContract({
    ...boostsContract,
    functionName: "getActiveBoosts",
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
