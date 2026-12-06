"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { ReactNode } from "react";
import { bytesToHex, zeroHash } from "viem";
import { useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { dmContract } from "@/config/dmContract";
    import { useMessagingKeys } from "@/hooks/useMessagingKeys";
import { useMyPubKey } from "@/hooks/useMyPubKey";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";

const PANEL_CLASSES =
  "rounded-xl border border-zinc-200 bg-white p-4 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400";

const BUTTON_CLASSES =
  "self-start rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-950";

// Affiche children seulement quand la clé publique est publiée et que les clés sont déverrouillées.
export function ActivateMessaging({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { keys, isUnlocking, error: unlockError, unlock } = useMessagingKeys();
  const published = useMyPubKey();
  const { mutate, data: hash, isPending, error: publishError } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (receipt.isSuccess) {
      queryClient.invalidateQueries();
    }
  }, [receipt.isSuccess, queryClient]);

  // La signature et la publication vont ensemble : l'une sans l'autre ne sert à rien.
  // Si les clés sont déjà déverrouillées (publication refusée juste avant), on ne redemande pas la signature.
  async function activate() {
    const derived = keys ?? (await unlock());
    if (derived) {
      mutate({
        ...dmContract,
        functionName: "setPubKey",
        args: [bytesToHex(derived.publicKey)],
      });
    }
  }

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

  if (published.data === zeroHash) {
    // receipt.isSuccess : on reste occupé le temps que la clé publiée soit relue.
    const isPublishing = isPending || receipt.isLoading || receipt.isSuccess;
    const error = publishError ?? unlockError;

    return (
      <div className={`${PANEL_CLASSES} flex flex-col gap-3`}>
        <p>
          Pour envoyer et recevoir des messages chiffrés, active ta messagerie.
          Ton wallet te demande d&apos;abord une signature gratuite, qui calcule
          ta clé de chiffrement, puis une transaction qui publie ta clé
          publique, une fois pour toutes.
        </p>
        <button
          type="button"
          disabled={isUnlocking || isPublishing}
          onClick={() => activate()}
          className={BUTTON_CLASSES}
        >
          {isUnlocking ? "Signature en attente…" : isPublishing ? "Publication…" : "Activer la messagerie"}
        </button>
        {error && <p className="text-sm text-red-600">{getContractErrorMessage(error)}</p>}
      </div>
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
          className={BUTTON_CLASSES}
        >
          {isUnlocking ? "Signature en attente…" : "Déverrouiller ma messagerie"}
        </button>
        {unlockError && <p className="text-sm text-red-600">{getContractErrorMessage(unlockError)}</p>}
      </div>
    );
  }

  // Ne jamais écraser une clé existante : les messages déjà reçus deviendraient illisibles.
  if (published.data.toLowerCase() !== bytesToHex(keys.publicKey).toLowerCase()) {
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
