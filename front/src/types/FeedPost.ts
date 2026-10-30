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
  hidden: boolean;
};
