"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { formatEther, parseEther, zeroAddress } from "viem";
import type { Address } from "viem";
import {
  useAccount,
  useBalance,
  useReadContract,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { donationsContract } from "@/config/donationsContract";
import { socialContract } from "@/config/socialContract";
import { useReceivedDonations } from "@/hooks/useReceivedDonations";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";

const PANEL_CLASSES =
  "rounded-xl border border-zinc-200 bg-white p-4 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400";
// Up to 18 decimals (wei), with a dot or a comma.
const AMOUNT_PATTERN = /^\d+([.,]\d{1,18})?$/;

function parseAmount(value: string): bigint | null {
  const trimmed = value.trim();
  if (!AMOUNT_PATTERN.test(trimmed)) {
    return null;
  }
  const amount = parseEther(trimmed.replace(",", "."));
  return amount > 0n ? amount : null;
}

function DonateForm({ recipient, pseudo }: { recipient: Address; pseudo: string }) {
  const [amountText, setAmountText] = useState("");
  const { address, chainId } = useAccount();
  const queryClient = useQueryClient();
  const balance = useBalance({ address, chainId: donationsContract.chainId });
  const author = useReadContract({
    ...socialContract,
    functionName: "authors",
    args: [address ?? zeroAddress],
    query: { enabled: address !== undefined },
  });
  const myDonations = useReadContract({
    ...donationsContract,
    functionName: "donated",
    args: [address ?? zeroAddress, recipient],
    query: { enabled: address !== undefined },
  });
  const { mutate, data: hash, isPending, error } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (receipt.isSuccess) {
      queryClient.invalidateQueries({ queryKey: ["donations-received"] });
      queryClient.invalidateQueries({ queryKey: myDonations.queryKey });
      queryClient.invalidateQueries({ queryKey: balance.queryKey });
    }
  }, [receipt.isSuccess, queryClient, myDonations.queryKey, balance.queryKey]);

  const amount = parseAmount(amountText);
  const isRegistered = author.data?.[1] ?? false;
  const isOverBalance = amount !== null && balance.data !== undefined && amount > balance.data.value;
  const isBusy = isPending || receipt.isLoading;
  const canDonate =
    isRegistered &&
    chainId === donationsContract.chainId &&
    amount !== null &&
    !isOverBalance &&
    !isBusy;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canDonate || amount === null) {
      return;
    }
    mutate(
      {
        ...donationsContract,
        functionName: "donate",
        args: [recipient],
        value: amount,
      },
      { onSuccess: () => setAmountText("") },
    );
  }

  if (!isRegistered) {
    return (
      <p className="text-sm text-zinc-500">Inscris-toi pour faire un don à @{pseudo}.</p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      {myDonations.data ? (
        <p className="text-sm text-zinc-500">
          Tu as déjà donné {formatEther(myDonations.data)} ETH à @{pseudo}.
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <label htmlFor="donation-amount" className="sr-only">
          Montant en ETH
        </label>
        <input
          id="donation-amount"
          inputMode="decimal"
          value={amountText}
          onChange={(event) => setAmountText(event.target.value)}
          placeholder="0.01"
          className="w-32 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
        />
        <span className="text-sm">ETH</span>
        <button
          type="submit"
          disabled={!canDonate}
          className="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-950"
        >
          {isBusy ? "Envoi…" : "Faire un don"}
        </button>
      </div>
      {amountText.trim() !== "" && amount === null ? (
        <p className="text-sm text-red-600">Montant invalide.</p>
      ) : null}
      {isOverBalance ? (
        <p className="text-sm text-red-600">Solde insuffisant.</p>
      ) : null}
      {receipt.isSuccess ? (
        <p className="text-sm text-zinc-500">Merci, ton don a été envoyé à @{pseudo}.</p>
      ) : null}
      {error ? (
        <p className="text-sm text-red-600">{getContractErrorMessage(error)}</p>
      ) : null}
    </form>
  );
}

export function DonationPanel({
  recipient,
  pseudo,
  isMe,
}: {
  recipient: Address;
  pseudo: string;
  isMe: boolean;
}) {
  const { address } = useAccount();
  const received = useReceivedDonations(recipient);

  return (
    <section className={`${PANEL_CLASSES} flex flex-col gap-3`}>
      <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">Dons</h2>
      {received.isSuccess ? (
        <p>
          {received.data.count === 0
            ? "Aucun don reçu pour l'instant."
            : `${received.data.count} don${received.data.count > 1 ? "s" : ""} reçu${received.data.count > 1 ? "s" : ""}, ${formatEther(received.data.total)} ETH au total.`}
        </p>
      ) : null}
      {received.isError ? (
        <p className="text-red-600">Impossible de lire les dons.</p>
      ) : null}
      {address && !isMe ? <DonateForm recipient={recipient} pseudo={pseudo} /> : null}
    </section>
  );
}
