import { zeroHash } from "viem";
import type { Address, Hex, PublicClient } from "viem";
import { dmContract } from "@/config/dmContract";
import { encryptMessage } from "@/lib/encryptMessage";

// Returns null when the recipient has not published a messaging key yet.
export async function buildMessagePayload(
  publicClient: PublicClient,
  recipient: Address,
  text: string,
  privateKey: Uint8Array,
): Promise<Hex | null> {
  const recipientPubKey = await publicClient.readContract({
    ...dmContract,
    functionName: "pubKeys",
    args: [recipient],
  });
  if (recipientPubKey === zeroHash) {
    return null;
  }
  return encryptMessage(text, recipientPubKey, privateKey);
}
