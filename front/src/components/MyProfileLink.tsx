"use client";

import Link from "next/link";
import { zeroAddress } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { tweetchainContract } from "@/config/contract";

// Shown only once the connected account is registered, since a profile is reached by pseudo.
export function MyProfileLink() {
  const { address } = useAccount();
  const author = useReadContract({
    ...tweetchainContract,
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
