import type { Address, PublicClient } from "viem";
import { followsContract } from "@/config/followsContract";
import { fetchAccountsPostsPage, type AuthorPostsPage } from "@/lib/fetchAuthorPosts";
import type { EntryCursor } from "@/lib/feedEntries";

export type FollowingFeedPage = AuthorPostsPage & { followsNobody: boolean };

// Une page du fil Abonnements : les posts et retweets des comptes que `viewer` suit (au plus 100,
// limite du contrat Follows), le plus récent d'abord.
export async function fetchFollowingFeedPage(
  publicClient: PublicClient,
  viewer: Address,
  cursor: EntryCursor | null,
): Promise<FollowingFeedPage> {
  const following = await publicClient.readContract({
    ...followsContract,
    functionName: "getFollowing",
    args: [viewer],
  });
  if (following.length === 0) {
    return { items: [], nextCursor: null, followsNobody: true };
  }
  const page = await fetchAccountsPostsPage(publicClient, [...following], cursor);
  return { ...page, followsNobody: false };
}
