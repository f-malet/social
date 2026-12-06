"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Rocket } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { zeroAddress } from "viem";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { boostsContract } from "@/config/boostsContract";
import { socialContract } from "@/config/socialContract";
import { socialTokenContract } from "@/config/socialTokenContract";
import { useBoostSettings } from "@/hooks/useBoostSettings";
import { useRefreshBalancesAfter } from "@/hooks/useRefreshBalancesAfter";
import { useSignPermit } from "@/hooks/useSignPermit";
import { useSocBalances } from "@/hooks/useSocBalances";
import { boostSlotsFullMessage } from "@/lib/boostSlots";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import { formatDuration } from "@/lib/formatDuration";
import { formatTokenAmount } from "@/lib/formatTokenAmount";
import type { FeedPost } from "@/types/FeedPost";

type Step = "idle" | "signing" | "sending";

// Tout utilisateur inscrit peut mettre en avant n'importe quel tweet visible, y compris le sien.
// Le prix et la durée sont lus dans Boosts (réglables par l'owner). Les SOC sont brûlés ;
// un tweet déjà en avant est prolongé d'une durée de plus. Au plus 3 tweets sont en avant en même temps :
// avant de signer, on vérifie qu'une place est libre (sauf prolongation), sinon on donne la date où une
// place se libère. Ces lectures ne se font qu'au clic, pour ne pas en lancer une par post du fil.
export function BoostButton({ post }: { post: FeedPost }) {
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<Error | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const publicClient = usePublicClient({ chainId: boostsContract.chainId });
  const { address, chainId } = useAccount();
  const author = useReadContract({
    ...socialContract,
    functionName: "authors",
    args: [address ?? zeroAddress],
    query: { enabled: address !== undefined },
  });
  const { soc } = useSocBalances();
  const { price, duration } = useBoostSettings();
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
  const hasEnoughSoc = soc !== undefined && price !== undefined && soc >= price;
  const isBusy = step !== "idle" || receipt.isLoading;
  const canBoost =
    isRegistered && isReady && chainId === boostsContract.chainId && hasEnoughSoc && !isBusy;

  async function boost() {
    if (!canBoost || price === undefined) {
      return;
    }
    setError(null);
    setNotice(null);
    try {
      const slotsFreeAt = await readSlotsFreeAt();
      if (slotsFreeAt !== null) {
        setNotice(boostSlotsFullMessage(slotsFreeAt));
        return;
      }

      setStep("signing");
      const { deadline, v, r, s } = await signPermit(boostsContract.address, price);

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

  // null si le tweet peut être mis en avant (place libre ou prolongation), sinon la date où une place se
  // libère. Si la lecture échoue, on laisse le contrat trancher : son refus donne aussi la date.
  async function readSlotsFreeAt(): Promise<bigint | null> {
    if (publicClient === undefined) {
      return null;
    }
    try {
      const [freeAt, until] = await Promise.all([
        publicClient.readContract({ ...boostsContract, functionName: "nextFreeSlotAt" }),
        publicClient.readContract({
          ...boostsContract,
          functionName: "boostedUntil",
          args: [post.id],
        }),
      ]);
      const now = BigInt(Math.floor(Date.now() / 1000));
      const isExtension = until > now;
      return freeAt > 0n && !isExtension ? freeAt : null;
    } catch {
      return null;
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
            ? "Mis en avant."
            : null;
  const priceText = price === undefined ? "…" : `${formatTokenAmount(price, 18, 0)} SOC`;
  const durationText = duration === undefined ? "…" : formatDuration(duration);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1 text-sm text-muted">
        <button
          type="button"
          disabled={!canBoost}
          onClick={boost}
          title={
            isRegistered && !hasEnoughSoc
              ? `Il te faut ${priceText}`
              : `Mettre en avant ${durationText} pour ${priceText} (prolonge si déjà en avant)`
          }
          aria-label="Mettre en avant"
          className="action action-boost"
        >
          <Rocket className="size-4" aria-hidden />
        </button>
        {status ? <span className="self-center text-xs">{status}</span> : null}
        {isRegistered && soc !== undefined && !hasEnoughSoc ? (
          <Link href="/wallet" className="link self-center text-xs">
            Acheter des SOC
          </Link>
        ) : null}
      </div>
      {notice ? <p className="text-sm text-warning">{notice}</p> : null}
      {error ? <p className="text-sm text-danger">{getContractErrorMessage(error)}</p> : null}
    </div>
  );
}
