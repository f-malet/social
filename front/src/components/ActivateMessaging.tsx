"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { ReactNode } from "react";
import { bytesToHex, zeroHash } from "viem";
import { useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { dmContract } from "@/config/dmContract";
import { useMyPubKey } from "@/hooks/useMyPubKey";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";

const PANEL_CLASSES =
  "rounded-xl border border-zinc-200 bg-white p-4 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400";

export function ActivateMessaging({
  publicKey,
  children,
}: {
  publicKey: Uint8Array;
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const published = useMyPubKey();
  const { mutate, data: hash, isPending, error } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (receipt.isSuccess) {
      queryClient.invalidateQueries();
    }
  }, [receipt.isSuccess, queryClient]);

  if (published.isPending) {
    return <p className={PANEL_CLASSES}>Lecture de ta clé publique…</p>;
  }

  if (published.isError) {
    return (
      <p className={`${PANEL_CLASSES} text-red-600`}>
        Impossible de lire le contrat de messagerie. Est-il déployé ?
      </p>
    );
  }

  const derivedKey = bytesToHex(publicKey);

  if (published.data === zeroHash) {
    const isBusy = isPending || receipt.isLoading;

    return (
      <div className={`${PANEL_CLASSES} flex flex-col gap-3`}>
        <p>
          Pour recevoir des messages, publie ta clé publique de chiffrement. Une
          seule transaction, à faire une fois pour toutes.
        </p>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => {
            mutate({
              ...dmContract,
              functionName: "setPubKey",
              args: [derivedKey],
            });
          }}
          className="self-start rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-950"
        >
          {isBusy ? "Activation…" : "Activer la messagerie"}
        </button>
        {error && <p className="text-sm text-red-600">{getContractErrorMessage(error)}</p>}
      </div>
    );
  }

  // Ne jamais écraser une clé existante : les messages déjà reçus deviendraient illisibles.
  if (published.data.toLowerCase() !== derivedKey.toLowerCase()) {
    return (
      <p className={`${PANEL_CLASSES} text-amber-700 dark:text-amber-500`}>
        La clé publiée pour ce compte ne correspond pas à celle générée par ta
        signature. Ton wallet ne produit sans doute pas toujours la même
        signature : la messagerie ne peut pas fonctionner avec lui.
      </p>
    );
  }

  return children;
}
