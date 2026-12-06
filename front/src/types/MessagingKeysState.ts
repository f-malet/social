import type { MessagingKeys } from "@/types/MessagingKeys";

export type MessagingKeysState = {
  keys: MessagingKeys | null;
  isUnlocking: boolean;
  error: Error | null;
  // Renvoie les clés dérivées, ou null si la signature a échoué ou a été refusée.
  unlock: () => Promise<MessagingKeys | null>;
};
