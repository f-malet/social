import { hexToBytes } from "viem";
import type { Hex } from "viem";
import { getSodium } from "@/lib/getSodium";
import type { MessagingKeys } from "@/types/MessagingKeys";

// Même wallet + même texte signé = mêmes clés, sur n'importe quel navigateur.
export async function deriveMessagingKeys(signature: Hex): Promise<MessagingKeys> {
  const sodium = await getSodium();
  const seed = sodium.crypto_generichash(32, hexToBytes(signature), null);
  const { publicKey, privateKey } = sodium.crypto_box_seed_keypair(seed);
  return { publicKey, privateKey };
}
