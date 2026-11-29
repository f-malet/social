import type { PublicClient } from "viem";
import { boostsContract } from "@/config/boostsContract";
import { fetchPostsByIds } from "@/lib/fetchPostsByIds";
import type { FeedPost } from "@/types/FeedPost";

// Number of tweets shown at the top of the feed.
const MAX_BOOSTED_POSTS = 3n;

export type BoostedPost = { post: FeedPost; until: bigint };

// The tweets currently forward, the most recently boosted first (the contract's order).
// A tweet hidden after being boosted is still listed by the contract: it is left out here.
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
