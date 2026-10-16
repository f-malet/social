import type { MessagingKeys } from "@/types/MessagingKeys";

export type MessagingKeysState = {
  keys: MessagingKeys | null;
  isUnlocking: boolean;
  error: Error | null;
  unlock: () => Promise<void>;
};
