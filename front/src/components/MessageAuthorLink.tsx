"use client";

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
      className="rounded-md px-1 text-sm text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
    >
      ✉️
    </Link>
  );
}
