import { bytesToHex, hexToBytes } from "viem";
import type { Address, Hex } from "viem";
import type { MessagingKeys } from "@/types/MessagingKeys";

// sessionStorage survives a reload but is wiped when the tab is closed.
const STORAGE_KEY = "tweetchain:messaging-keys";

type StoredKeys = {
  owner: Address;
  publicKey: Hex;
  privateKey: Hex;
};

// Returns the raw string so useSyncExternalStore gets a stable snapshot.
export function readStoredMessagingKeys(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function parseStoredMessagingKeys(
  raw: string | null,
): { owner: Address; keys: MessagingKeys } | null {
  if (raw === null) {
    return null;
  }
  try {
    const stored = JSON.parse(raw) as StoredKeys;
    return {
      owner: stored.owner,
      keys: {
        publicKey: hexToBytes(stored.publicKey),
        privateKey: hexToBytes(stored.privateKey),
      },
    };
  } catch {
    return null;
  }
}

export function saveMessagingKeys(owner: Address, keys: MessagingKeys) {
  const stored: StoredKeys = {
    owner,
    publicKey: bytesToHex(keys.publicKey),
    privateKey: bytesToHex(keys.privateKey),
  };
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Storage unavailable (private mode, blocked): the keys stay in memory only.
  }
}

export function clearMessagingKeys() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
}
