"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useAccount, useReadContract } from "wagmi";
import { zeroAddress } from "viem";
import { ActivateMessaging } from "@/components/ActivateMessaging";
import { Inbox } from "@/components/Inbox";
import { tweetchainContract } from "@/config/contract";
import { useMessagingKeys } from "@/hooks/useMessagingKeys";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";

const PANEL_CLASSES =
  "rounded-xl border border-zinc-200 bg-white p-4 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400";

export function MessagingPanel() {
  const { address, isConnected, chainId } = useAccount();
  const { keys, isUnlocking, error, unlock } = useMessagingKeys();
  const author = useReadContract({
    ...tweetchainContract,
    functionName: "authors",
    args: [address ?? zeroAddress],
    query: { enabled: address !== undefined },
  });

  if (!isConnected) {
    return <p className={PANEL_CLASSES}>Connecte ton wallet pour accéder à tes messages.</p>;
  }

  if (chainId !== tweetchainContract.chainId) {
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

  if (!keys) {
    return (
      <div className={`${PANEL_CLASSES} flex flex-col gap-3`}>
        <p>
          Tes messages sont chiffrés. Signe le message de déverrouillage dans ton
          wallet pour les lire : la signature est gratuite et ne crée pas de
          transaction.
        </p>
        <button
          type="button"
          disabled={isUnlocking}
          onClick={() => unlock()}
          className="self-start rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-950"
        >
          {isUnlocking ? "Signature en attente…" : "Déverrouiller ma messagerie"}
        </button>
        {error && <p className="text-sm text-red-600">{getContractErrorMessage(error)}</p>}
      </div>
    );
  }

  return (
    <ActivateMessaging publicKey={keys.publicKey}>
      {/* Inbox reads ?to= with useSearchParams, which needs a Suspense boundary. */}
      <Suspense>
        <Inbox />
      </Suspense>
    </ActivateMessaging>
  );
}
