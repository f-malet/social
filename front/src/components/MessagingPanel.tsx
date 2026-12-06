"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useAccount, useReadContract } from "wagmi";
import { zeroAddress } from "viem";
import { ActivateMessaging } from "@/components/ActivateMessaging";
import { Inbox } from "@/components/Inbox";
import { socialContract } from "@/config/socialContract";

const PANEL_CLASSES =
  "rounded-xl border border-zinc-200 bg-white p-4 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400";

export function MessagingPanel() {
  const { address, isConnected, chainId } = useAccount();
  const author = useReadContract({
    ...socialContract,
    functionName: "authors",
    args: [address ?? zeroAddress],
    query: { enabled: address !== undefined },
  });

  if (!isConnected) {
    return <p className={PANEL_CLASSES}>Connecte ton wallet pour accéder à tes messages.</p>;
  }

  if (chainId !== socialContract.chainId) {
    return (
      <p className={PANEL_CLASSES}>
        Ton wallet n&apos;est pas sur le bon réseau.{" "}
        <Link href="/" className="font-medium underline">
          Retour à l&apos;accueil
        </Link>
      </p>
    );
  }

  if (author.isPending) {
    return <p className={PANEL_CLASSES}>Chargement de ton profil…</p>;
  }

  const [, exists] = author.data ?? ["", false];

  if (!exists) {
    return (
      <p className={PANEL_CLASSES}>
        Inscris-toi d&apos;abord pour utiliser la messagerie.{" "}
        <Link href="/" className="font-medium underline">
          S&apos;inscrire
        </Link>
      </p>
    );
  }

  return (
    <ActivateMessaging>
      {/* Inbox lit ?to= avec useSearchParams, qui a besoin d'une frontière Suspense. */}
      <Suspense>
        <Inbox />
      </Suspense>
    </ActivateMessaging>
  );
}
