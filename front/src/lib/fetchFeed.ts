import type { Address, PublicClient } from "viem";
import { socialDeployBlock, socialContract } from "@/config/socialContract";
import type { FeedPost } from "@/types/FeedPost";

export const FEED_SIZE = 10;

type PostEvent = {
  content: string;
  timestamp: bigint;
};

function getLatestIds(total: number): bigint[] {
  const ids: bigint[] = [];
  const lowestId = Math.max(0, total - FEED_SIZE);
  for (let id = total - 1; id >= lowestId; id--) {
    ids.push(BigInt(id));
  }
  return ids;
}

export async function fetchFeed(publicClient: PublicClient): Promise<FeedPost[]> {
  const total = await publicClient.readContract({
    ...socialContract,
    functionName: "getPostsCount",
  });

  const ids = getLatestIds(Number(total));
  if (ids.length === 0) {
    return [];
  }

  const logsPromise = publicClient.getContractEvents({
    ...socialContract,
    eventName: "PostCreated",
    args: { id: ids },
    fromBlock: socialDeployBlock,
  });

  const postsPromise = Promise.all(
    ids.map((id) => {
      return publicClient.readContract({
        ...socialContract,
        functionName: "getPost",
        args: [id],
      });
    }),
  );

  const [logs, posts] = await Promise.all([logsPromise, postsPromise]);

  const eventById = new Map<bigint, PostEvent>();
  for (const log of logs) {
    if (log.args.id !== undefined) {
      eventById.set(log.args.id, {
        content: log.args.content ?? "",
        timestamp: log.args.timestamp ?? 0n,
      });
    }
  }

  const authorAddresses = [...new Set(posts.map((post) => post.author))];
  const authorEntries = await Promise.all(
    authorAddresses.map(async (author): Promise<[Address, string]> => {
      const [pseudo] = await publicClient.readContract({
        ...socialContract,
        functionName: "authors",
        args: [author],
      });
      return [author, pseudo];
    }),
  );
  const pseudoByAuthor = new Map(authorEntries);

  return ids.map((id, index) => {
    const post = posts[index];
    const postEvent = eventById.get(id);
    return {
      id,
      author: post.author,
      pseudo: pseudoByAuthor.get(post.author) ?? "",
      content: postEvent?.content ?? "",
      timestamp: postEvent?.timestamp ?? 0n,
      nbLikes: post.nbLikes,
      nbDislikes: post.nbDislikes,
      nbReposts: post.nbReposts,
      hidden: post.hidden,
    };
  });
}
