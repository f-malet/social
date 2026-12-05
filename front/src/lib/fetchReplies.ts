import type { PublicClient } from "viem";
import { socialContract } from "@/config/socialContract";
import { fetchPostsByIds } from "@/lib/fetchPostsByIds";
import type { FeedPost } from "@/types/FeedPost";

export const REPLIES_LIMIT = 50;

// Les REPLIES_LIMIT premières réponses d'un post, de la plus ancienne à la plus récente.
// Aucune si le post est masqué : le contrat renvoie alors une liste vide.
export async function fetchReplies(publicClient: PublicClient, id: bigint): Promise<FeedPost[]> {
  const replyIds = await publicClient.readContract({
    ...socialContract,
    functionName: "getReplies",
    args: [id, 0n, BigInt(REPLIES_LIMIT)],
  });
  const postById = await fetchPostsByIds(publicClient, [...replyIds]);
  return replyIds.flatMap((replyId) => {
    const reply = postById.get(replyId);
    // Une réponse masquée n'apparaît plus du tout.
    return reply && !reply.hidden ? [reply] : [];
  });
}
