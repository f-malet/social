import type { Address } from "viem";
import type { FeedPost } from "@/types/FeedPost";

export type FeedItem =
  | { kind: "post"; post: FeedPost }
  | {
      kind: "repost";
      post: FeedPost;
      reposter: Address;
      reposterPseudo: string;
      timestamp: bigint;
    };
