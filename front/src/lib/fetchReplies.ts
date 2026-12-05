import type { PublicClient } from "viem";
import { socialContract } from "@/config/socialContract";
import { fetchPostsByIds } from "@/lib/fetchPostsByIds";
import type { FeedPost } from "@/types/FeedPost";

export const REPLIES_PAGE_SIZE = 10;

export type RepliesPage = {
  replies: FeedPost[];
  nextOffset: number | null;
};

// Une page des réponses d'un post, de la plus ancienne à la plus récente. Aucune si le post est
// masqué : le contrat renvoie alors une liste vide.
export async function fetchRepliesPage(
  publicClient: PublicClient,
  id: bigint,
  offset: number,
): Promise<RepliesPage> {
  const [parent, replyIds] = await Promise.all([
    publicClient.readContract({ ...socialContract, functionName: "getPost", args: [id] }),
    publicClient.readContract({
      ...socialContract,
      functionName: "getReplies",
      args: [id, BigInt(offset), BigInt(REPLIES_PAGE_SIZE)],
    }),
  ]);
  const postById = await fetchPostsByIds(publicClient, [...replyIds]);
  const replies = replyIds.flatMap((replyId) => {
    const reply = postById.get(replyId);
    // Une réponse masquée n'apparaît plus du tout.
    return reply && !reply.hidden ? [reply] : [];
  });
  const next = offset + replyIds.length;
  return { replies, nextOffset: replyIds.length > 0 && next < parent.nbReplies ? next : null };
}
