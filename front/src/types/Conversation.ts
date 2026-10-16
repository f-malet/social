import type { Address } from "viem";
import type { DirectMessage } from "@/types/DirectMessage";

export type Conversation = {
  counterpart: Address;
  pseudo: string;
  messages: DirectMessage[];
};
