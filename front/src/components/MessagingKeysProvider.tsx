"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import type { Address } from "viem";
import { useAccount, useSignMessage } from "wagmi";
import { MessagingKeysContext } from "@/contexts/MessagingKeysContext";
import { deriveMessagingKeys } from "@/lib/deriveMessagingKeys";
import { KEY_DERIVATION_MESSAGE } from "@/lib/messagingRules";
import type { MessagingKeys } from "@/types/MessagingKeys";

type UnlockedKeys = {
  owner: Address;
  keys: MessagingKeys;
};

// Keys live in memory only: they are lost on reload and ignored once the account changes.
export function MessagingKeysProvider({ children }: { children: ReactNode }) {
  const { address } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const [unlocked, setUnlocked] = useState<UnlockedKeys | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const keys = unlocked !== null && unlocked.owner === address ? unlocked.keys : null;

  async function unlock() {
    if (!address) {
      return;
    }
    setIsUnlocking(true);
    setError(null);
    try {
      const signature = await signMessageAsync({ message: KEY_DERIVATION_MESSAGE });
      setUnlocked({ owner: address, keys: await deriveMessagingKeys(signature) });
    } catch (unlockError) {
      setError(unlockError as Error);
    } finally {
      setIsUnlocking(false);
    }
  }

  return (
    <MessagingKeysContext value={{ keys, isUnlocking, error, unlock }}>
      {children}
    </MessagingKeysContext>
  );
}
