"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { isAddressEqual } from "viem";
import { useAccount, useReadContract, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { donationsContract } from "@/config/donationsContract";
import { formatBps, parsePercentToBps } from "@/lib/bps";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";

// Réglage de la commission brûlée sur chaque don, réservé à l'owner de Donations.
// Bornes vérifiées ici et par le contrat : de 0 à MAX_DONATION_FEE_BPS (50 %).
export function DonationFeeForm() {
  const { address, chainId } = useAccount();
  const queryClient = useQueryClient();
  const [percentText, setPercentText] = useState("");
  const feeBps = useReadContract({ ...donationsContract, functionName: "donationFeeBps" });
  const maxBps = useReadContract({ ...donationsContract, functionName: "MAX_DONATION_FEE_BPS" });
  const owner = useReadContract({ ...donationsContract, functionName: "owner" });
  const { mutate, data: hash, isPending, error } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (receipt.isSuccess) {
      // Le taux est lu par le formulaire de don : on relit tout.
      queryClient.invalidateQueries();
    }
  }, [receipt.isSuccess, queryClient]);

  if (feeBps.data === undefined || maxBps.data === undefined || owner.data === undefined) {
    const readError = feeBps.error ?? maxBps.error ?? owner.error;
    return readError ? (
      <p className="text-sm text-red-600">{getReadErrorMessage(readError)}</p>
    ) : (
      <p className="text-sm text-zinc-500">Chargement de la commission…</p>
    );
  }

  const isOwner = address !== undefined && isAddressEqual(address, owner.data);
  const newBps = parsePercentToBps(percentText);
  const isOverMax = newBps !== null && newBps > maxBps.data;
  const isBusy = isPending || receipt.isLoading;
  const canSave =
    isOwner &&
    chainId === donationsContract.chainId &&
    newBps !== null &&
    !isOverMax &&
    newBps !== feeBps.data &&
    !isBusy;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || newBps === null) {
      return;
    }
    mutate(
      { ...donationsContract, functionName: "setDonationFeeBps", args: [newBps] },
      { onSuccess: () => setPercentText("") },
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <h2 className="font-medium text-zinc-950 dark:text-zinc-50">Commission des dons</h2>
      <p className="text-sm text-zinc-500">
        Actuellement <span className="font-semibold">{formatBps(feeBps.data)}</span> de chaque don
        sont brûlés au profit de la trésorerie. Le changement ne vaut que pour les dons suivants.
      </p>
      {isOwner ? (
        <>
          <div className="flex items-center gap-2">
            <label htmlFor="donation-fee" className="sr-only">
              Nouvelle commission en %
            </label>
            <input
              id="donation-fee"
              inputMode="decimal"
              value={percentText}
              onChange={(event) => setPercentText(event.target.value)}
              placeholder={`De 0 à ${formatBps(maxBps.data)}`}
              className="w-40 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
            />
            <span className="text-zinc-500">%</span>
            <button
              type="submit"
              disabled={!canSave}
              className="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-950"
            >
              {isBusy ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
          {percentText.trim() !== "" && newBps === null ? (
            <p className="text-sm text-red-600">
              Un pourcentage, avec au plus 2 décimales (par exemple 5 ou 7,5).
            </p>
          ) : null}
          {isOverMax ? (
            <p className="text-sm text-red-600">
              La commission ne peut pas dépasser {formatBps(maxBps.data)}.
            </p>
          ) : null}
          {error ? <p className="text-sm text-red-600">{getContractErrorMessage(error)}</p> : null}
        </>
      ) : (
        <p className="text-sm text-zinc-500">Seul le propriétaire du contrat Donations peut la changer.</p>
      )}
    </form>
  );
}
