"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import type { Address } from "viem";
import { useAccount, useAccountEffect, useSignMessage } from "wagmi";
import { MessagingKeysContext } from "@/contexts/MessagingKeysContext";
import { deriveMessagingKeys } from "@/lib/deriveMessagingKeys";
import {
  clearMessagingKeys,
  parseStoredMessagingKeys,
  readStoredMessagingKeys,
  saveMessagingKeys,
} from "@/lib/messagingKeysStorage";
import { KEY_DERIVATION_MESSAGE } from "@/lib/messagingRules";
import type { MessagingKeys } from "@/types/MessagingKeys";

type UnlockedKeys = {
  owner: Address;
  keys: MessagingKeys;
};

// sessionStorage fires no event in the tab that writes it: re-renders come from setUnlocked.
function subscribeToNothing() {
  return () => {};
}

// Keys are kept in sessionStorage: they survive a reload, are wiped when the tab
// is closed or the wallet disconnects, and are ignored once the account changes.
export function MessagingKeysProvider({ children }: { children: ReactNode }) {
  const { address } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const [unlocked, setUnlocked] = useState<UnlockedKeys | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  // The server snapshot is null: sessionStorage does not exist during server rendering.
  const storedRaw = useSyncExternalStore(subscribeToNothing, readStoredMessagingKeys, () => null);
  const stored = useMemo(() => parseStoredMessagingKeys(storedRaw), [storedRaw]);

  useAccountEffect({
    onDisconnect() {
      clearMessagingKeys();
      setUnlocked(null);
    },
  });

  const current = unlocked ?? stored;
  const keys = current !== null && current.owner === address ? current.keys : null;

  async function unlock() {
    if (!address) {
      return;
    }
    setIsUnlocking(true);
    setError(null);
    try {
      const signature = await signMessageAsync({ message: KEY_DERIVATION_MESSAGE });
      const derived = await deriveMessagingKeys(signature);
      saveMessagingKeys(address, derived);
      setUnlocked({ owner: address, keys: derived });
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
