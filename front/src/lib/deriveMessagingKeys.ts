import { hexToBytes } from "viem";
import type { Hex } from "viem";
import { getSodium } from "@/lib/getSodium";
import type { MessagingKeys } from "@/types/MessagingKeys";

// Same wallet + same signed text = same keys, on any browser.
export async function deriveMessagingKeys(signature: Hex): Promise<MessagingKeys> {
  const sodium = await getSodium();
  const seed = sodium.crypto_generichash(32, hexToBytes(signature), null);
  const { publicKey, privateKey } = sodium.crypto_box_seed_keypair(seed);
  return { publicKey, privateKey };
}
