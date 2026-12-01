"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { formatUnits, isAddress, isAddressEqual } from "viem";
import { useAccount, useWriteContract } from "wagmi";
import { socialTokenContract } from "@/config/socialTokenContract";
import { useRefreshBalancesAfter } from "@/hooks/useRefreshBalancesAfter";
import { useTreasury } from "@/hooks/useTreasury";
import { formatTokenAmount } from "@/lib/formatTokenAmount";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import { parseTokenAmount } from "@/lib/parseTokenAmount";

const PANEL_CLASSES =
  "rounded-xl border border-zinc-200 bg-white p-4 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400";
const INPUT_CLASSES =
  "rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700";
const USDC_DECIMALS = 6;

function WithdrawForm({ surplus }: { surplus: bigint }) {
  const { address, chainId } = useAccount();
  const [recipient, setRecipient] = useState<string>(address ?? "");
  const [amountText, setAmountText] = useState("");
  const [withdrawn, setWithdrawn] = useState<bigint | null>(null);
  const { queryKey: treasuryQueryKey } = useTreasury();
  const { mutate, data: hash, isPending, error } = useWriteContract();
  // L'owner peut s'envoyer l'excédent à lui-même : son solde USDC change aussi.
  const receipt = useRefreshBalancesAfter(hash, [treasuryQueryKey]);

  const amount = parseTokenAmount(amountText, USDC_DECIMALS, USDC_DECIMALS);
  const isRecipientValid = isAddress(recipient);
  const isOverSurplus = amount !== null && amount > surplus;
  const isBusy = isPending || receipt.isLoading;
  const canWithdraw =
    chainId === socialTokenContract.chainId &&
    isRecipientValid &&
    amount !== null &&
    !isOverSurplus &&
    !isBusy;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWithdraw || amount === null || !isAddress(recipient)) {
      return;
    }
    setWithdrawn(null);
    mutate(
      { ...socialTokenContract, functionName: "withdrawSurplus", args: [recipient, amount] },
      {
        onSuccess: () => {
          setAmountText("");
          setWithdrawn(amount);
        },
      },
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <h3 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">Retirer l&apos;excédent</h3>
      <label htmlFor="withdraw-recipient" className="text-sm">
        Adresse du destinataire
      </label>
      <input
        id="withdraw-recipient"
        value={recipient}
        onChange={(event) => setRecipient(event.target.value.trim())}
        placeholder="0x…"
        className={`${INPUT_CLASSES} font-mono text-sm`}
      />
      {recipient !== "" && !isRecipientValid ? (
        <p className="text-sm text-red-600">Adresse invalide.</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="withdraw-amount" className="sr-only">
          Montant en USDC
        </label>
        <input
          id="withdraw-amount"
          inputMode="decimal"
          value={amountText}
          onChange={(event) => setAmountText(event.target.value)}
          placeholder="0.1"
          className={`${INPUT_CLASSES} w-32`}
        />
        <span className="text-sm">USDC</span>
        <button
          type="button"
          disabled={surplus === 0n || isBusy}
          onClick={() => setAmountText(formatUnits(surplus, USDC_DECIMALS))}
          className="rounded-lg border border-zinc-300 px-3 py-2 text-sm disabled:opacity-40 dark:border-zinc-700"
        >
          Tout retirer
        </button>
        <button
          type="submit"
          disabled={!canWithdraw}
          className="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-950"
        >
          {isPending ? "Envoi…" : receipt.isLoading ? "Confirmation…" : "Retirer"}
        </button>
      </div>
      {amountText.trim() !== "" && amount === null ? (
        <p className="text-sm text-red-600">Montant invalide.</p>
      ) : null}
      {isOverSurplus ? (
        <p className="text-sm text-red-600">Montant supérieur à l&apos;excédent.</p>
      ) : null}
      {receipt.isSuccess && withdrawn !== null ? (
        <p className="text-sm text-zinc-500">
          {formatTokenAmount(withdrawn, USDC_DECIMALS, USDC_DECIMALS)} USDC envoyés.
        </p>
      ) : null}
      {error ? <p className="text-sm text-red-600">{getContractErrorMessage(error)}</p> : null}
    </form>
  );
}

// Affiché seulement pour l'owner de SocialToken. Le masquer n'est que du confort : le contrat lui-même
// refuse withdrawSurplus à tout autre compte (onlyOwner).
export function TreasuryPanel() {
  const { address } = useAccount();
  const { owner, held, reserve, surplus, isError } = useTreasury();

  if (!address || !owner || !isAddressEqual(address, owner)) {
    return null;
  }

  return (
    <section className={`${PANEL_CLASSES} flex flex-col gap-3`}>
      <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">Trésorerie</h2>
      {isError || held === undefined || reserve === undefined || surplus === undefined ? (
        <p className="text-red-600">Impossible de lire la trésorerie.</p>
      ) : (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt>USDC détenus</dt>
            <dd className="font-semibold text-zinc-950 dark:text-zinc-50">
              {formatTokenAmount(held, USDC_DECIMALS, USDC_DECIMALS)}
            </dd>
            <dt>Réserve</dt>
            <dd className="font-semibold text-zinc-950 dark:text-zinc-50">
              {formatTokenAmount(reserve, USDC_DECIMALS, USDC_DECIMALS)}
            </dd>
            <dt>Excédent</dt>
            <dd className="font-semibold text-zinc-950 dark:text-zinc-50">
              {formatTokenAmount(surplus, USDC_DECIMALS, USDC_DECIMALS)}
            </dd>
          </dl>
          <p className="text-sm text-zinc-500">
            La réserve rembourse tous les SOC en circulation et n&apos;est jamais retirable.
            L&apos;excédent vient des SOC brûlés par les mises en avant.
          </p>
          <WithdrawForm surplus={surplus} />
        </>
      )}
    </section>
  );
}
