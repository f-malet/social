import type { Address, PublicClient } from "viem";
import { deployBlock, tweetchainContract } from "@/config/contract";
import { FEED_SIZE } from "@/lib/fetchFeed";
import type { FeedPost } from "@/types/FeedPost";

// The latest posts of one author, most recent first. `author` is indexed in PostCreated.
export async function fetchAuthorPosts(
  publicClient: PublicClient,
  author: Address,
  pseudo: string,
): Promise<FeedPost[]> {
  const logs = await publicClient.getContractEvents({
    ...tweetchainContract,
    eventName: "PostCreated",
    args: { author },
    fromBlock: deployBlock,
  });

  const latestLogs = logs
    .filter((log) => log.args.id !== undefined)
    .sort((a, b) => ((a.args.id as bigint) < (b.args.id as bigint) ? 1 : -1))
    .slice(0, FEED_SIZE);

  const posts = await Promise.all(
    latestLogs.map((log) => {
      return publicClient.readContract({
        ...tweetchainContract,
        functionName: "getPost",
        args: [log.args.id as bigint],
      });
    }),
  );

  return latestLogs.map((log, index) => {
    const post = posts[index];
    return {
      id: log.args.id as bigint,
      author: post.author,
      pseudo,
      content: log.args.content ?? "",
      timestamp: log.args.timestamp ?? 0n,
      nbLikes: post.nbLikes,
      nbDislikes: post.nbDislikes,
      hidden: post.hidden,
    };
  });
}
