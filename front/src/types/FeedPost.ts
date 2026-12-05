import type { Address } from "viem";

export type FeedPost = {
  id: bigint;
  author: Address;
  pseudo: string;
  content: string;
  timestamp: bigint;
  nbLikes: bigint;
  nbDislikes: bigint;
  nbReposts: bigint;
  // Masqué lui-même, ou réponse dont le parent est masqué (même règle que isPostHidden).
  hidden: boolean;
  isReply: boolean;
  parentId: bigint;
  // Pseudo de l'auteur du parent, pour « En réponse à @x » ; vide pour un post autonome.
  parentPseudo: string;
  nbReplies: bigint;
};
