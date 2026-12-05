"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";
import { zeroAddress } from "viem";
import type { Address } from "viem";
import { useAccount, useReadContract, useWriteContract } from "wagmi";
import { RefreshErrorNotice } from "@/components/RefreshErrorNotice";
import { donationsContract } from "@/config/donationsContract";
import { socialContract } from "@/config/socialContract";
import { socialTokenContract } from "@/config/socialTokenContract";
import { useReceivedDonations } from "@/hooks/useReceivedDonations";
import { useRefreshBalancesAfter } from "@/hooks/useRefreshBalancesAfter";
import { useSignPermit } from "@/hooks/useSignPermit";
import { useSocBalances } from "@/hooks/useSocBalances";
import { formatTokenAmount } from "@/lib/formatTokenAmount";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import { hasTooManyDecimals, parseTokenAmount } from "@/lib/parseTokenAmount";
import { formatBps } from "@/lib/bps";
import { donationFee } from "@/lib/socPrice";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";

const PANEL_CLASSES =
  "rounded-xl border border-zinc-200 bg-white p-4 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400";
// 0,001 SOC, comme le formulaire de rachat : les montants restent lisibles.
const MAX_SOC_DECIMALS = 3;

type Step = "idle" | "signing" | "sending";

function DonateForm({ recipient, pseudo }: { recipient: Address; pseudo: string }) {
  const [amountText, setAmountText] = useState("");
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<Error | null>(null);
  const { address, chainId } = useAccount();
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
  const { soc } = useSocBalances();
  const { signPermit, isReady } = useSignPermit(socialTokenContract);
  const { mutateAsync: writeContract, data: hash } = useWriteContract();
  // Rafraîchit les soldes SOC, le total reçu et « déjà donné ».
  const receipt = useRefreshBalancesAfter(hash, [["donations-received"], myDonations.queryKey]);

  const amount = parseTokenAmount(amountText, MAX_SOC_DECIMALS, 18);
  const feeBps = useReadContract({ ...donationsContract, functionName: "donationFeeBps" });
  const fee = amount !== null && feeBps.data !== undefined ? donationFee(amount, feeBps.data) : null;
  const isRegistered = author.data?.[1] ?? false;
  const isOverBalance = amount !== null && soc !== undefined && amount > soc;
  const isBusy = step !== "idle" || receipt.isLoading;
  const canDonate =
    isRegistered &&
    isReady &&
    chainId === donationsContract.chainId &&
    amount !== null &&
    fee !== null &&
    !isOverBalance &&
    !isBusy;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canDonate || amount === null) {
      return;
    }
    setError(null);
    try {
      setStep("signing");
      const { deadline, v, r, s } = await signPermit(donationsContract.address, amount);

      setStep("sending");
      await writeContract({
        ...donationsContract,
        functionName: "donateWithPermit",
        args: [recipient, amount, deadline, v, r, s],
      });
      setAmountText("");
    } catch (caught) {
      setError(caught as Error);
    } finally {
      setStep("idle");
    }
  }

  if (!isRegistered) {
    return (
      <p className="text-sm text-zinc-500">Inscris-toi pour faire un don à @{pseudo}.</p>
    );
  }

  const buttonLabel =
    step === "signing"
      ? "Signature…"
      : step === "sending"
        ? "Envoi…"
        : receipt.isLoading
          ? "Confirmation…"
          : "Faire un don";

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      {myDonations.data ? (
        <p className="text-sm text-zinc-500">
          Tu as déjà donné {formatTokenAmount(myDonations.data, 18)} SOC à @{pseudo}.
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <label htmlFor="donation-amount" className="sr-only">
          Montant en SOC
        </label>
        <input
          id="donation-amount"
          inputMode="decimal"
          value={amountText}
          onChange={(event) => setAmountText(event.target.value)}
          placeholder="100"
          className="w-32 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
        />
        <span className="text-sm">SOC</span>
        <button
          type="submit"
          disabled={!canDonate}
          className="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-950"
        >
          {buttonLabel}
        </button>
      </div>
      {amount !== null && fee !== null && feeBps.data !== undefined ? (
        <p className="text-sm text-zinc-500">
          {formatBps(feeBps.data)} brûlés : @{pseudo} reçoit {formatTokenAmount(amount - fee, 18, MAX_SOC_DECIMALS)} SOC.
        </p>
      ) : null}
      {amountText.trim() !== "" && amount === null ? (
        <p className="text-sm text-red-600">
          {hasTooManyDecimals(amountText, MAX_SOC_DECIMALS)
            ? `${MAX_SOC_DECIMALS} décimales maximum.`
            : "Montant invalide."}
        </p>
      ) : null}
      {isOverBalance ? (
        <p className="text-sm text-red-600">
          Solde SOC insuffisant.{" "}
          <Link href="/wallet" className="underline">
            Acheter des SOC
          </Link>
        </p>
      ) : null}
      {receipt.isSuccess ? (
        <p className="text-sm text-zinc-500">Merci, ton don a été envoyé à @{pseudo}.</p>
      ) : null}
      {error ? <p className="text-sm text-red-600">{getContractErrorMessage(error)}</p> : null}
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
      {received.data !== undefined ? (
        <p>
          {received.data.count === 0
            ? "Aucun don reçu pour l'instant."
            : `${received.data.count} don${received.data.count > 1 ? "s" : ""} reçu${received.data.count > 1 ? "s" : ""}, ${formatTokenAmount(received.data.total, 18)} SOC au total.`}
        </p>
      ) : null}
      {received.isError && received.data === undefined ? (
        <p className="text-red-600">
          Impossible de lire les dons. {getReadErrorMessage(received.error)}
        </p>
      ) : null}
      {received.data !== undefined ? <RefreshErrorNotice error={received.error} /> : null}
      {address && !isMe ? <DonateForm recipient={recipient} pseudo={pseudo} /> : null}
    </section>
  );
}
