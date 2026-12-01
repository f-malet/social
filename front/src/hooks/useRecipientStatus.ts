"use client";

import { zeroAddress, zeroHash } from "viem";
import type { Address } from "viem";
import { useReadContract } from "wagmi";
import { socialContract } from "@/config/socialContract";
import { dmContract } from "@/config/dmContract";

export type RecipientStatus =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "unknown" }
  | { kind: "inactive"; pseudo: string }
  | { kind: "ready"; pseudo: string };

// Indique qui se cache derrière une adresse et si cette personne peut déjà recevoir des messages.
export function useRecipientStatus(recipient: Address | null): RecipientStatus {
  const enabled = recipient !== null;
  const author = useReadContract({
    ...socialContract,
    functionName: "authors",
    args: [recipient ?? zeroAddress],
    query: { enabled },
  });
  const pubKey = useReadContract({
    ...dmContract,
    functionName: "pubKeys",
    args: [recipient ?? zeroAddress],
    query: { enabled },
  });

  if (author.isError || pubKey.isError) {
    return { kind: "error" };
  }
  if (!author.data || pubKey.data === undefined) {
    return { kind: "loading" };
  }

  const [pseudo, exists] = author.data;
  if (!exists) {
    return { kind: "unknown" };
  }
  if (pubKey.data === zeroHash) {
    return { kind: "inactive", pseudo };
  }
  return { kind: "ready", pseudo };
}
