import { bytesToHex, concat, hexToBytes } from "viem";
import type { Hex } from "viem";
import { getSodium } from "@/lib/getSodium";
import { NONCE_BYTES } from "@/lib/messagingRules";

// Contenu envoyé on-chain : le nonce (24 octets) suivi du message chiffré par crypto_box.
export async function encryptMessage(
  text: string,
  recipientPubKey: Hex,
  privateKey: Uint8Array,
): Promise<Hex> {
  const sodium = await getSodium();
  const nonce = sodium.randombytes_buf(NONCE_BYTES);
  const ciphertext = sodium.crypto_box_easy(
    text,
    nonce,
    hexToBytes(recipientPubKey),
    privateKey,
  );
  return bytesToHex(concat([nonce, ciphertext]));
}
