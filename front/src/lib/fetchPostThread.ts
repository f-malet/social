import type { PublicClient } from "viem";
import { socialContract } from "@/config/socialContract";
import { fetchPostsByIds } from "@/lib/fetchPostsByIds";
import type { FeedPost } from "@/types/FeedPost";

// Le post affiché par /post/<id> : l'id d'une réponse mène à son parent. null si le post n'existe pas.
// Les réponses sont lues à part (useReplies), comme sous une carte du fil.
export async function fetchPostThread(
  publicClient: PublicClient,
  id: bigint,
): Promise<FeedPost | null> {
  const total = await publicClient.readContract({
    ...socialContract,
    functionName: "getPostsCount",
  });
  if (id >= total) {
    return null;
  }

  const post = await publicClient.readContract({
    ...socialContract,
    functionName: "getPost",
    args: [id],
  });
  const rootId = post.isReply ? post.parentId : id;
  const postById = await fetchPostsByIds(publicClient, [rootId]);
  return postById.get(rootId) ?? null;
}
