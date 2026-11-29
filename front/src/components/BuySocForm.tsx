"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { parseSignature, parseUnits } from "viem";
import type { PublicClient } from "viem";
import { useAccount, usePublicClient, useSignTypedData, useWriteContract } from "wagmi";
import { socialTokenContract } from "@/config/socialTokenContract";
import { usdcContract } from "@/config/usdcContract";
import { usePermitDomain } from "@/hooks/usePermitDomain";
import { useRefreshBalancesAfter } from "@/hooks/useRefreshBalancesAfter";
import { useSocBalances } from "@/hooks/useSocBalances";
import { formatTokenAmount } from "@/lib/formatTokenAmount";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import { buildPermitTypedData, PERMIT_VALIDITY_SECONDS } from "@/lib/permit";

// Up to 6 decimals (USDC units), with a dot or a comma.
const AMOUNT_PATTERN = /^\d+([.,]\d{1,6})?$/;
// Same constant and formula as SocialToken: 1 SOC = 0.001 USDC.
const SOC_PRICE = 1_000n;
const ONE_SOC = 10n ** 18n;

function parseUsdcAmount(value: string): bigint | null {
  const trimmed = value.trim();
  if (!AMOUNT_PATTERN.test(trimmed)) {
    return null;
  }
  const amount = parseUnits(trimmed.replace(",", "."), 6);
  return amount > 0n ? amount : null;
}

type Step = "idle" | "signing" | "sending";

export function BuySocForm() {
  const [amountText, setAmountText] = useState("");
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<Error | null>(null);
  const [boughtSoc, setBoughtSoc] = useState<bigint | null>(null);
  const { address, chainId } = useAccount();
  const publicClient = usePublicClient({ chainId: usdcContract.chainId });
  const { usdc } = useSocBalances();
  const { domain } = usePermitDomain(usdcContract);
  const { mutateAsync: signTypedData } = useSignTypedData();
  const { mutateAsync: writeContract, data: hash } = useWriteContract();
  const receipt = useRefreshBalancesAfter(hash);

  const amount = parseUsdcAmount(amountText);
  const socAmount = amount !== null ? (amount * ONE_SOC) / SOC_PRICE : null;
  const isOverBalance = amount !== null && usdc !== undefined && amount > usdc;
  const isBusy = step !== "idle" || receipt.isLoading;
  const canBuy =
    address !== undefined &&
    chainId === usdcContract.chainId &&
    domain !== undefined &&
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
      const client = publicClient as PublicClient;
      // Read at click time, so the nonce and the deadline are up to date. The chain's
      // time, not the computer's: the local node's clock may have been moved forward.
      const nonce = await client.readContract({
        ...usdcContract,
        functionName: "nonces",
        args: [address],
      });
      const latestBlock = await client.getBlock();
      const deadline = latestBlock.timestamp + PERMIT_VALIDITY_SECONDS;

      setStep("signing");
      const signature = await signTypedData(
        buildPermitTypedData({
          domain,
          owner: address,
          spender: socialTokenContract.address,
          value: amount,
          nonce,
          deadline,
        }),
      );
      // The contract takes the signature in its three parts.
      const { v, r, s, yParity } = parseSignature(signature);

      setStep("sending");
      await writeContract({
        ...socialTokenContract,
        functionName: "buyWithPermit",
        args: [amount, deadline, Number(v ?? BigInt(yParity) + 27n), r, s],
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
