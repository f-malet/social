import type { PublicClient } from "viem";
import { socialContract } from "@/config/socialContract";
import { FEED_SIZE } from "@/lib/fetchFeed";
import { fetchPostsByIds } from "@/lib/fetchPostsByIds";
import type { FeedItem } from "@/types/FeedItem";

export type HashtagPostsPage = {
  items: FeedItem[];
  nextOffset: number | null;
};

// Une page des posts d'un hashtag, le plus récent d'abord. Le contrat donne directement les ids
// (getHashtagPosts) ; le texte et les compteurs viennent ensuite de fetchPostsByIds.
export async function fetchHashtagPostsPage(
  publicClient: PublicClient,
  name: string,
  offset: number,
): Promise<HashtagPostsPage> {
  const [total, ids] = await Promise.all([
    publicClient.readContract({
      ...socialContract,
      functionName: "getHashtagPostsCount",
      args: [name],
    }),
    publicClient.readContract({
      ...socialContract,
      functionName: "getHashtagPosts",
      args: [name, BigInt(offset), BigInt(FEED_SIZE)],
    }),
  ]);

  const postById = await fetchPostsByIds(publicClient, [...ids]);
  const items = ids.flatMap((id): FeedItem[] => {
    const post = postById.get(id);
    // Un post masqué n'apparaît plus du tout.
    return post && !post.hidden ? [{ kind: "post", post }] : [];
  });
  const next = offset + ids.length;
  return { items, nextOffset: next < Number(total) ? next : null };
}
