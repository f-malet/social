"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { formatEther } from "viem";
import { useAccount, useWriteContract } from "wagmi";
import { socialTokenContract } from "@/config/socialTokenContract";
import { useRefreshBalancesAfter } from "@/hooks/useRefreshBalancesAfter";
import { useSocBalances } from "@/hooks/useSocBalances";
import { formatTokenAmount } from "@/lib/formatTokenAmount";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import { hasTooManyDecimals, parseTokenAmount } from "@/lib/parseTokenAmount";
import { SOC_PER_USDC_UNIT, socToUsdc } from "@/lib/socPrice";

// 0,001 SOC vaut une unité d'USDC : avec 3 décimales au plus, rien n'est perdu à l'arrondi.
const MAX_SOC_DECIMALS = 3;
const USDC_DECIMALS = 6;

export function RedeemSocForm() {
  const [amountText, setAmountText] = useState("");
  const [receivedUsdc, setReceivedUsdc] = useState<bigint | null>(null);
  const { chainId } = useAccount();
  const { soc } = useSocBalances();
  const { mutate, data: hash, isPending, error } = useWriteContract();
  const receipt = useRefreshBalancesAfter(hash);

  const amount = parseTokenAmount(amountText, MAX_SOC_DECIMALS, 18);
  const usdcAmount = amount !== null ? socToUsdc(amount) : null;
  const isOverBalance = amount !== null && soc !== undefined && amount > soc;
  const isBusy = isPending || receipt.isLoading;
  const canRedeem =
    chainId === socialTokenContract.chainId && amount !== null && !isOverBalance && !isBusy;
  // Le solde arrondi vers le bas au millième de SOC : la poussière reste dans le wallet au lieu d'être brûlée.
  const redeemableBalance = soc !== undefined ? soc - (soc % SOC_PER_USDC_UNIT) : 0n;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canRedeem || amount === null || usdcAmount === null) {
      return;
    }
    setReceivedUsdc(null);
    mutate(
      { ...socialTokenContract, functionName: "redeem", args: [amount] },
      {
        onSuccess: () => {
          setAmountText("");
          setReceivedUsdc(usdcAmount);
        },
      },
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <h3 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">Revendre des SOC</h3>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="redeem-amount" className="sr-only">
          Montant en SOC
        </label>
        <input
          id="redeem-amount"
          inputMode="decimal"
          value={amountText}
          onChange={(event) => setAmountText(event.target.value)}
          placeholder="900"
          className="w-32 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
        />
        <span className="text-sm">SOC</span>
        <button
          type="button"
          disabled={redeemableBalance === 0n || isBusy}
          onClick={() => setAmountText(formatEther(redeemableBalance))}
          className="rounded-lg border border-zinc-300 px-3 py-2 text-sm disabled:opacity-40 dark:border-zinc-700"
        >
          Tout revendre
        </button>
        <button
          type="submit"
          disabled={!canRedeem}
          className="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-950"
        >
          {isPending ? "Envoi…" : receipt.isLoading ? "Confirmation…" : "Revendre"}
        </button>
      </div>
      {usdcAmount !== null ? (
        <p className="text-sm text-zinc-500">= {formatTokenAmount(usdcAmount, USDC_DECIMALS)} USDC</p>
      ) : null}
      {amountText.trim() !== "" && amount === null ? (
        <p className="text-sm text-red-600">
          {hasTooManyDecimals(amountText, MAX_SOC_DECIMALS)
            ? `${MAX_SOC_DECIMALS} décimales maximum.`
            : "Montant invalide."}
        </p>
      ) : null}
      {isOverBalance ? <p className="text-sm text-red-600">Solde SOC insuffisant.</p> : null}
      {receipt.isSuccess && receivedUsdc !== null ? (
        <p className="text-sm text-zinc-500">
          {formatTokenAmount(receivedUsdc, USDC_DECIMALS)} USDC reçus.
        </p>
      ) : null}
      {error ? <p className="text-sm text-red-600">{getContractErrorMessage(error)}</p> : null}
    </form>
  );
}
