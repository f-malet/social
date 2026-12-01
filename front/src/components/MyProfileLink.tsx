"use client";

import Link from "next/link";
import { zeroAddress } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { socialContract } from "@/config/socialContract";

// Affiché seulement quand le compte connecté est inscrit, puisqu'on accède à un profil par son pseudo.
export function MyProfileLink() {
  const { address } = useAccount();
  const author = useReadContract({
    ...socialContract,
    functionName: "authors",
    args: [address ?? zeroAddress],
    query: { enabled: address !== undefined },
  });

  const [pseudo, exists] = author.data ?? ["", false];
  if (!address || !exists) {
    return null;
  }

  return (
    <Link
      href={`/u/${pseudo}`}
      className="text-sm font-medium text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-50"
    >
      Mon profil
    </Link>
  );
}
