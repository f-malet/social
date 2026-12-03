import type { PublicClient } from "viem";
import { socialContract } from "@/config/socialContract";
import { FEED_SIZE } from "@/lib/fetchFeed";
import { fetchPostsByIds } from "@/lib/fetchPostsByIds";
import type { FeedItem } from "@/types/FeedItem";

export type HashtagPosts = {
  total: bigint;
  items: FeedItem[];
};

// Les derniers posts d'un hashtag, le plus récent d'abord. Le contrat donne directement les ids
// (getHashtagPosts) ; le texte et les compteurs viennent ensuite de fetchPostsByIds.
export async function fetchHashtagPosts(
  publicClient: PublicClient,
  name: string,
): Promise<HashtagPosts> {
  const [total, ids] = await Promise.all([
    publicClient.readContract({
      ...socialContract,
      functionName: "getHashtagPostsCount",
      args: [name],
    }),
    publicClient.readContract({
      ...socialContract,
      functionName: "getHashtagPosts",
      args: [name, 0n, BigInt(FEED_SIZE)],
    }),
  ]);

  const postById = await fetchPostsByIds(publicClient, [...ids]);
  const items = ids.flatMap((id): FeedItem[] => {
    const post = postById.get(id);
    return post ? [{ kind: "post", post }] : [];
  });
  return { total, items };
}
