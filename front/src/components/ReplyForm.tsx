"use client";

import { zeroAddress } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { ComposeForm } from "@/components/ComposeForm";
import { socialContract } from "@/config/socialContract";

// Le formulaire de réponse, ou ce qui manque pour pouvoir répondre.
export function ReplyForm({ parentId }: { parentId: bigint }) {
  const { address, chainId } = useAccount();
  const author = useReadContract({
    ...socialContract,
    functionName: "authors",
    args: [address ?? zeroAddress],
    query: { enabled: address !== undefined },
  });

  if (address === undefined) {
    return <p className="text-sm text-zinc-500">Connecte ton wallet pour répondre.</p>;
  }
  if (chainId !== socialContract.chainId) {
    return <p className="text-sm text-zinc-500">Passe ton wallet sur le bon réseau pour répondre.</p>;
  }
  if (author.data === undefined) {
    return null;
  }
  if (!author.data[1]) {
    return <p className="text-sm text-zinc-500">Inscris-toi pour répondre.</p>;
  }
  return <ComposeForm parentId={parentId} />;
}
