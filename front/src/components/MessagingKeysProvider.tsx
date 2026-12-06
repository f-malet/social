"use client";

import { useQueryClient } from "@tanstack/react-query";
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

// sessionStorage ne déclenche aucun événement dans l'onglet qui écrit : les re-rendus viennent de setUnlocked.
function subscribeToNothing() {
  return () => {};
}

// Les clés sont gardées dans sessionStorage : elles survivent à un rechargement, sont effacées quand l'onglet
// est fermé ou que le wallet se déconnecte, et sont ignorées dès que le compte change.
export function MessagingKeysProvider({ children }: { children: ReactNode }) {
  const { address } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const queryClient = useQueryClient();
  const [unlocked, setUnlocked] = useState<UnlockedKeys | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  // L'instantané serveur est null : sessionStorage n'existe pas pendant le rendu côté serveur.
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

  async function unlock(): Promise<MessagingKeys | null> {
    if (!address) {
      return null;
    }
    setIsUnlocking(true);
    setError(null);
    try {
      const signature = await signMessageAsync({ message: KEY_DERIVATION_MESSAGE });
      const derived = await deriveMessagingKeys(signature);
      saveMessagingKeys(address, derived);
      setUnlocked({ owner: address, keys: derived });
      // Les conversations en cache peuvent dater d'une activation précédente (par exemple avant un
      // changement de compte) : on les relit tout de suite au lieu d'attendre le prochain rafraîchissement.
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      return derived;
    } catch (unlockError) {
      setError(unlockError as Error);
      return null;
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
