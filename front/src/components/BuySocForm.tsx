"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useAccount, useWriteContract } from "wagmi";
import { socialTokenContract } from "@/config/socialTokenContract";
import { usdcContract } from "@/config/usdcContract";
import { useRefreshBalancesAfter } from "@/hooks/useRefreshBalancesAfter";
import { useSignPermit } from "@/hooks/useSignPermit";
import { useSocBalances } from "@/hooks/useSocBalances";
import { formatTokenAmount } from "@/lib/formatTokenAmount";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import { parseTokenAmount } from "@/lib/parseTokenAmount";
import { usdcToSoc } from "@/lib/socPrice";

const USDC_DECIMALS = 6;

type Step = "idle" | "signing" | "sending";

export function BuySocForm() {
  const [amountText, setAmountText] = useState("");
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<Error | null>(null);
  const [boughtSoc, setBoughtSoc] = useState<bigint | null>(null);
  const { chainId } = useAccount();
  const { usdc } = useSocBalances();
  const { signPermit, isReady } = useSignPermit(usdcContract);
  const { mutateAsync: writeContract, data: hash } = useWriteContract();
  const receipt = useRefreshBalancesAfter(hash);

  const amount = parseTokenAmount(amountText, USDC_DECIMALS, USDC_DECIMALS);
  const socAmount = amount !== null ? usdcToSoc(amount) : null;
  const isOverBalance = amount !== null && usdc !== undefined && amount > usdc;
  const isBusy = step !== "idle" || receipt.isLoading;
  const canBuy =
    isReady &&
    chainId === usdcContract.chainId &&
    amount !== null &&
    !isOverBalance &&
    !isBusy;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canBuy || amount === null || socAmount === null) {
      return;
    }
    setError(null);
    setBoughtSoc(null);
    try {
      setStep("signing");
      const { deadline, v, r, s } = await signPermit(socialTokenContract.address, amount);

      setStep("sending");
      await writeContract({
        ...socialTokenContract,
        functionName: "buyWithPermit",
        args: [amount, deadline, v, r, s],
      });
      setAmountText("");
      setBoughtSoc(socAmount);
    } catch (caught) {
      setError(caught as Error);
    } finally {
      setStep("idle");
    }
  }

  const buttonLabel =
    step === "signing"
      ? "Signature…"
      : step === "sending"
        ? "Envoi…"
        : receipt.isLoading
          ? "Confirmation…"
          : "Acheter";

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <h3 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">Acheter des SOC</h3>
      <div className="flex items-center gap-2">
        <label htmlFor="buy-amount" className="sr-only">
          Montant en USDC
        </label>
        <input
          id="buy-amount"
          inputMode="decimal"
          value={amountText}
          onChange={(event) => setAmountText(event.target.value)}
          placeholder="5"
          className="w-32 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
        />
        <span className="text-sm">USDC</span>
        <button
          type="submit"
          disabled={!canBuy}
          className="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-950"
        >
          {buttonLabel}
        </button>
      </div>
      {socAmount !== null ? (
        <p className="text-sm text-zinc-500">= {formatTokenAmount(socAmount, 18)} SOC</p>
      ) : null}
      {amountText.trim() !== "" && amount === null ? (
        <p className="text-sm text-red-600">Montant invalide.</p>
      ) : null}
      {isOverBalance ? <p className="text-sm text-red-600">Solde USDC insuffisant.</p> : null}
      {receipt.isSuccess && boughtSoc !== null ? (
        <p className="text-sm text-zinc-500">{formatTokenAmount(boughtSoc, 18)} SOC achetés.</p>
      ) : null}
      {error ? <p className="text-sm text-red-600">{getContractErrorMessage(error)}</p> : null}
      {receipt.isError ? (
        <p className="text-sm text-red-600">{getContractErrorMessage(receipt.error)}</p>
      ) : null}
    </form>
  );
}
