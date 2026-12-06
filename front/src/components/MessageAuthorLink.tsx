"use client";

import { Mail } from "lucide-react";
import Link from "next/link";
import { isAddressEqual } from "viem";
import type { Address } from "viem";
import { useAccount } from "wagmi";

// Masqué sur ses propres posts : /messages vérifie si l'auteur peut recevoir des messages.
export function MessageAuthorLink({ author, pseudo }: { author: Address; pseudo: string }) {
  const { address } = useAccount();

  if (!address || isAddressEqual(address, author)) {
    return null;
  }

  return (
    <Link
      href={`/messages?to=${author}`}
      title={`Envoyer un message privé à @${pseudo}`}
      aria-label={`Envoyer un message privé à @${pseudo}`}
      className="action action-message"
    >
      <Mail className="size-4" aria-hidden />
    </Link>
  );
}
