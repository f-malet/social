import { hexToBytes } from "viem";
import type { Hex } from "viem";
import { getSodium } from "@/lib/getSodium";
import { MAC_BYTES, NONCE_BYTES } from "@/lib/messagingRules";

// Renvoie null quand le contenu est malformé ou n'a pas été chiffré pour cette paire de clés.
export async function decryptMessage(
  data: Hex,
  otherPubKey: Hex,
  privateKey: Uint8Array,
): Promise<string | null> {
  const sodium = await getSodium();
  const bytes = hexToBytes(data);
  if (bytes.length < NONCE_BYTES + MAC_BYTES) {
    return null;
  }
  try {
    const plaintext = sodium.crypto_box_open_easy(
      bytes.slice(NONCE_BYTES),
      bytes.slice(0, NONCE_BYTES),
      hexToBytes(otherPubKey),
      privateKey,
    );
    return sodium.to_string(plaintext);
  } catch {
    return null;
  }
}
