import type { PublicClient } from "viem";
import { socialDeployBlock, socialContract } from "@/config/socialContract";
import { fetchPseudos } from "@/lib/fetchPseudos";
import type { FeedPost } from "@/types/FeedPost";
import { getLogsInRanges } from "@/lib/getLogsInRanges";

// Le contenu et la date viennent de PostCreated, les votes et la visibilité de getPost.
export async function fetchPostsByIds(
  publicClient: PublicClient,
  ids: bigint[],
): Promise<Map<bigint, FeedPost>> {
  const uniqueIds = [...new Set(ids)];
  if (uniqueIds.length === 0) {
    return new Map();
  }

  const [logs, posts] = await Promise.all([
    getLogsInRanges(publicClient, socialDeployBlock, (fromBlock, toBlock) =>
      publicClient.getContractEvents({
        ...socialContract,
        eventName: "PostCreated",
        args: { id: uniqueIds },
        fromBlock,
        toBlock,
      }),
    ),
    Promise.all(
      uniqueIds.map((id) => {
        return publicClient.readContract({
          ...socialContract,
          functionName: "getPost",
          args: [id],
        });
      }),
    ),
  ]);

  const logById = new Map(logs.map((log) => [log.args.id, log.args]));
  const pseudoByAuthor = await fetchPseudos(
    publicClient,
    posts.map((post) => post.author),
  );

  return new Map(
    uniqueIds.map((id, index): [bigint, FeedPost] => {
      const post = posts[index];
      const postEvent = logById.get(id);
      return [
        id,
        {
          id,
          author: post.author,
          pseudo: pseudoByAuthor.get(post.author) ?? "",
          content: postEvent?.content ?? "",
          timestamp: postEvent?.timestamp ?? 0n,
          nbLikes: post.nbLikes,
          nbDislikes: post.nbDislikes,
          nbReposts: post.nbReposts,
          hidden: post.hidden,
        },
      ];
    }),
  );
}
