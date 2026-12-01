"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState } from "react";
import { zeroAddress } from "viem";
import { useAccount, useReadContract, useWriteContract } from "wagmi";
import { boostsContract } from "@/config/boostsContract";
import { socialContract } from "@/config/socialContract";
import { socialTokenContract } from "@/config/socialTokenContract";
import { useRefreshBalancesAfter } from "@/hooks/useRefreshBalancesAfter";
import { useSignPermit } from "@/hooks/useSignPermit";
import { useSocBalances } from "@/hooks/useSocBalances";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import { BOOST_PRICE } from "@/lib/socPrice";
import type { FeedPost } from "@/types/FeedPost";

const BUTTON_CLASSES =
  "flex items-center gap-1 rounded-lg border border-zinc-200 px-2 py-1 enabled:hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:enabled:hover:bg-zinc-800";

type Step = "idle" | "signing" | "sending";

// Tout utilisateur inscrit peut mettre en avant n'importe quel tweet visible, y compris le sien.
// Les 100 SOC sont brûlés ; un tweet déjà en avant est prolongé de 24 heures.
export function BoostButton({ post }: { post: FeedPost }) {
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<Error | null>(null);
  const { address, chainId } = useAccount();
  const author = useReadContract({
    ...socialContract,
    functionName: "authors",
    args: [address ?? zeroAddress],
    query: { enabled: address !== undefined },
  });
  const { soc } = useSocBalances();
  const { signPermit, isReady } = useSignPermit(socialTokenContract);
  const { mutateAsync: writeContract, data: hash } = useWriteContract();
  const receipt = useRefreshBalancesAfter(hash);
  const queryClient = useQueryClient();

  // La section « Mis en avant » affiche le tweet tout de suite, sans attendre son rafraîchissement de 15 s.
  // ["boosts"] est une clé fixe : l'effet ne s'exécute qu'une fois par mise en avant confirmée.
  useEffect(() => {
    if (receipt.isSuccess) {
      queryClient.invalidateQueries({ queryKey: ["boosts"] });
    }
  }, [receipt.isSuccess, queryClient]);

  const isRegistered = author.data?.[1] ?? false;
  const hasEnoughSoc = soc !== undefined && soc >= BOOST_PRICE;
  const isBusy = step !== "idle" || receipt.isLoading;
  const canBoost =
    isRegistered &&
    isReady &&
    chainId === boostsContract.chainId &&
    hasEnoughSoc &&
    !isBusy;

  async function boost() {
    if (!canBoost) {
      return;
    }
    setError(null);
    try {
      setStep("signing");
      const { deadline, v, r, s } = await signPermit(boostsContract.address, BOOST_PRICE);

      setStep("sending");
      await writeContract({
        ...boostsContract,
        functionName: "boostWithPermit",
        args: [post.id, deadline, v, r, s],
      });
    } catch (caught) {
      setError(caught as Error);
    } finally {
      setStep("idle");
    }
  }

  const status =
    step === "signing"
      ? "Signature…"
      : step === "sending"
        ? "Envoi…"
        : receipt.isLoading
          ? "Confirmation…"
          : receipt.isSuccess
            ? "Mis en avant pour 24 h."
            : null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2 text-sm text-zinc-500">
        <button
          type="button"
          disabled={!canBoost}
          onClick={boost}
          title={
            isRegistered && !hasEnoughSoc
              ? "Il te faut 100 SOC"
              : "Mettre en avant 24 h pour 100 SOC (prolonge si déjà en avant)"
          }
          className={BUTTON_CLASSES}
        >
          🚀
        </button>
        {status ? <span className="self-center text-xs">{status}</span> : null}
        {isRegistered && soc !== undefined && !hasEnoughSoc ? (
          <Link href="/wallet" className="self-center text-xs underline">
            Acheter des SOC
          </Link>
        ) : null}
      </div>
      {error ? <p className="text-sm text-red-600">{getContractErrorMessage(error)}</p> : null}
    </div>
  );
}
