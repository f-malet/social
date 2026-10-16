import type { Address } from "viem";

export type DirectMessage = {
  id: string;
  from: Address;
  to: Address;
  text: string | null;
  timestamp: bigint;
  isMine: boolean;
};
